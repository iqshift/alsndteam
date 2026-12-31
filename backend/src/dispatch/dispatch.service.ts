import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { ACTIVE_DRIVER_ORDER_STATUSES, MAX_AUTOMATIC_DRIVER_ORDERS, committedDriverBalance } from '../orders/order-capacity';

@Injectable()
export class DispatchService implements OnModuleInit {
  private readonly logger = new Logger(DispatchService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private isRedisAvailable = false;

  // Configurable broadcast settings
  private readonly broadcastDelayMs: number;
  private readonly maxTiers: number;
  private readonly redisUrl: string;

  constructor(
    private prisma: PrismaService,
    private events: EventsGateway,
    private config: ConfigService,
    private notifications: NotificationsService,
  ) {
    this.redisUrl = this.config.get('REDIS_URL', 'redis://localhost:6379');
    this.broadcastDelayMs = this.config.get('BROADCAST_DELAY_MS', 3000);
    this.maxTiers = this.config.get('MAX_TIERS', 5);
  }

  onModuleInit() {
    try {
      const connection = { connection: { url: this.redisUrl, maxRetriesPerRequest: 1 } };

      this.queue = new Queue('order-broadcast', {
        ...connection,
        defaultJobOptions: {
          removeOnComplete: true,
          removeOnFail: true,
        },
      });

      this.worker = new Worker(
        'order-broadcast',
        async (job: Job) => {
          await this.handleBroadcastJob(job.data.orderId, job.data.tier);
        },
        {
          ...connection,
          concurrency: 10,
        },
      );

      this.worker.on('failed', (job, err) => {
        this.logger.error(`Broadcast job ${job?.id} failed: ${err.message}`);
      });

      this.worker.on('error', (err) => {
        // Silently log or handle redis disconnect
        this.isRedisAvailable = false;
      });

      this.isRedisAvailable = true;
      this.logger.log('DispatchService initialized with BullMQ Redis connection.');
    } catch (err: any) {
      this.logger.warn(`Redis is not available (${err.message}). Falling back to in-memory dispatch timers.`);
      this.isRedisAvailable = false;
      this.queue = null;
      this.worker = null;
    }
  }

  // ─── Broadcast to Nearby Drivers ───
  async broadcastOrder(orderId: string, tier: number = 1) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: {
          include: { restaurantZone: { select: { name: true } } },
        },
        zone: { select: { name: true } },
      },
    });

    if (!order || order.status !== 'searching_driver') return;

    // جلب الإعدادات (الأولوية لإعدادات المحافظة التابع لها الطلب)
    let maxSearchDuration = 20;
    let maxSearchRadius = 10;
    let driverDecisionDuration = 30;

    if (order.governorateId || order.restaurant?.governorateId) {
      const govId = order.governorateId || order.restaurant?.governorateId;
      const gov = await this.prisma.governorate.findUnique({
        where: { id: govId },
      });
      if (gov) {
        maxSearchDuration = gov.maxSearchDuration ?? 20;
        maxSearchRadius = Number(gov.maxSearchRadius ?? 10);
        driverDecisionDuration = gov.driverDecisionDuration ?? 30;
      }
    } else {
      const adminSettings = await this.prisma.adminSettings.findUnique({
        where: { id: 'default' },
      });
      const settings = (adminSettings?.settings as any) || {};
      maxSearchDuration = settings.maxSearchDuration ?? 20;
      maxSearchRadius = settings.maxSearchRadius ?? 10;
      driverDecisionDuration = settings.driverDecisionDuration ?? 30;
    }

    // 1. التحقق من انتهاء دورة حياة الطلب (الوقت المنقضي)
    const elapsedMs = Date.now() - order.createdAt.getTime();
    if (elapsedMs >= maxSearchDuration * 60 * 1000) {
      this.logger.log(`Order ${orderId} search duration expired (${maxSearchDuration} min). Cancelling.`);
      await this.prisma.order.update({
        where: { id: orderId },
        data: { status: 'no_drivers_available', cancelledAt: new Date() },
      });
      // تحديث الحالة لتطبيق المطعم
      this.events.broadcastOrderStatus(orderId, 'no_drivers_available');
      // إخبار السائقين بإلغاء الإشعار العالق
      this.events.notifyOrderAccepted(orderId, null);
      // ── إشعار FCM للمطعم عند انتهاء دورة البحث ──
      try {
        const expiredOrder = await this.prisma.order.findUnique({ where: { id: orderId } });
        if (expiredOrder) {
          await this.notifications.notifyRestaurantOrderStatus(
            expiredOrder.restaurantId,
            expiredOrder.orderNumber,
            'no_drivers_available',
          );
        }
      } catch (notifErr) {
        this.logger.warn(`FCM no_drivers_available failed: ${notifErr.message}`);
      }
      return;
    }

    // 2. حساب المدى الحالي بناءً على الـ Tier والـ Cycle الحاليين
    // عند الوصول إلى موجة تتجاوز maxTiers (مثلاً tier=6)، يعاد البث من الموجة 1 (effectiveTier=1) ونصف القطر 2 كم
    const effectiveTier = ((tier - 1) % this.maxTiers) + 1;
    const currentRadius = (maxSearchRadius / this.maxTiers) * effectiveTier;

    // إذا كنا في بداية دورة جديدة (effectiveTier === 1 وكان tier > 1)، نتيح إعادة البث للسائقين من جديد
    if (effectiveTier === 1 && tier > 1) {
      await this.prisma.orderBroadcast.deleteMany({
        where: { orderId },
      });
    }

    // حساب الاستقطاع الكلي المطلوب (استقطاع السائق + عمولة المطعم)
    const totalRequiredDeduction = Number(order.driverDeduction) + Number(order.restaurantCommission);

    const whereDriver: any = {
      availabilityStatus: { in: ['available', 'on_delivery'] },
      status: 'active',
      walletBalance: { gt: 0, gte: totalRequiredDeduction },
      locationUpdatedAt: {
        gte: new Date(Date.now() - 15 * 60 * 1000), // 15 minutes ago
      },
    };

    if (order.governorateId) {
      whereDriver.governorateId = order.governorateId;
    }

    // فلترة السائقين حسب نوع المركبة المطلوبة في الطلب + سويج استلام طلبات المركبة الأخرى
    const requestedVehicle = order.vehicleType === 'car' ? 'car' : 'bike';
    whereDriver.OR = [
      { vehicleType: requestedVehicle },
      { canAcceptBikeOrders: true },
    ];

    // Find available drivers
    const allDrivers = await this.prisma.driver.findMany({
      where: whereDriver,
      select: {
        id: true,
        name: true,
        phone: true,
        walletBalance: true,
        lat: true,
        lng: true,
        orders: {
          where: { status: { in: ACTIVE_DRIVER_ORDER_STATUSES } },
          select: { driverDeduction: true, restaurantCommission: true },
        },
      },
    });

    // Filter out drivers who already received this order in current cycle
    const existingBroadcasts = await this.prisma.orderBroadcast.findMany({
      where: { orderId },
      select: { driverId: true },
    });
    const broadcastedDriverIds = new Set(
      existingBroadcasts.map((b) => b.driverId),
    );

    const filteredDrivers = allDrivers.filter((driver) =>
      !broadcastedDriverIds.has(driver.id) &&
      driver.orders.length < MAX_AUTOMATIC_DRIVER_ORDERS &&
      Number(driver.walletBalance) >=
        committedDriverBalance(driver.orders) + totalRequiredDeduction,
    );

    // Calculate distance and sort
    const driversWithDistance = filteredDrivers
      .map((d) => ({
        ...d,
        distance: this.calculateDistance(
          Number(order.restaurant.lat),
          Number(order.restaurant.lng),
          Number(d.lat),
          Number(d.lng),
        ),
      }))
      .filter((d) => d.distance <= currentRadius) // فقط السائقين داخل النطاق الحالي
      .sort((a, b) => a.distance - b.distance);

    const slicedDrivers = driversWithDistance.slice(0, effectiveTier === 1 ? 5 : 10);

    if (slicedDrivers.length === 0) {
      // طالما لم تنتهِ مدة البحث (20 دقيقة)، نستمر بالجدولة والتنقل للموجة القادمة
      this.scheduleBroadcast(orderId, tier + 1);
      return;
    }

    // Record broadcasts
    for (const driver of slicedDrivers) {
      await this.prisma.orderBroadcast.create({
        data: {
          orderId,
          driverId: driver.id,
          tier: effectiveTier,
        },
      });

      const zoneName =
        (order.restaurant as any)?.restaurantZone?.name ||
        (order as any)?.zone?.name ||
        order.restaurant.address ||
        '';

      this.events.notifyDriverNewOrder(driver.id, {
        orderId,
        restaurantName: order.restaurant.name,
        restaurantImage: order.restaurant.imageUrl,
        businessType: order.restaurant.businessType,
        restaurantLat: Number(order.restaurant.lat),
        restaurantLng: Number(order.restaurant.lng),
        zoneName,
        vehicleType: order.vehicleType || 'bike',
        deliveryPrice: order.deliveryPrice,
        driverDeduction: order.driverDeduction,
        restaurantCommission: order.restaurantCommission,
        orderValue: order.orderValue,
        customerAddress: order.customerAddress,
        nearestLandmark: order.nearestLandmark,
        isFreeDelivery: order.isFreeDelivery ?? false,
        tier: effectiveTier,
        decisionDuration: driverDecisionDuration,
      });

      // ── إشعار FCM للسائق عبر push notification ──
      try {
        await this.notifications.notifyDriverNewOrder(
          driver.id,
          order.orderNumber,
          order.customerAddress,
          Number(order.deliveryPrice),
          order.id,
          driverDecisionDuration,
        );
      } catch (notifErr) {
        this.logger.warn(`FCM driver broadcast failed for ${driver.id}: ${notifErr.message}`);
      }
    }

    this.scheduleBroadcast(orderId, tier + 1);

    this.logger.log(
      `Broadcast cycle (tier ${effectiveTier}, radius: ${currentRadius.toFixed(1)}km): order ${orderId} sent to ${slicedDrivers.length} drivers`,
    );
  }

  // ─── Calculate Distance (Haversine formula) ───
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371; // Radius of the earth in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) *
        Math.cos(this.deg2rad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in km
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  // ─── Schedule Delayed Broadcast ───
  private async scheduleBroadcast(orderId: string, nextTier: number) {
    const adminSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const settings = (adminSettings?.settings as any) || {};
    const driverDecisionDuration = settings.driverDecisionDuration ?? 30; // بالثواني
    const delayMs = driverDecisionDuration * 1000;

    if (this.queue && this.isRedisAvailable) {
      try {
        await this.queue.add(
          'next-tier',
          { orderId, tier: nextTier },
          {
            delay: delayMs,
            jobId: `broadcast_${orderId}_tier_${nextTier}_${Date.now()}`,
          },
        );
        return;
      } catch (_) {
        this.isRedisAvailable = false;
      }
    }

    // Fallback to in-memory setTimeout if Redis is unavailable
    setTimeout(() => {
      this.handleBroadcastJob(orderId, nextTier);
    }, delayMs);
  }

  // ─── Handle Broadcast Job ───
  private async handleBroadcastJob(orderId: string, tier?: number) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.status !== 'searching_driver') return;

    let nextTier = tier;
    if (!nextTier) {
      const lastBroadcast = await this.prisma.orderBroadcast.findFirst({
        where: { orderId },
        orderBy: { tier: 'desc' },
      });
      nextTier = (lastBroadcast?.tier || 0) + 1;
    }

    await this.broadcastOrder(orderId, nextTier);
  }

  // ─── Cancel Broadcast Job ───
  async cancelBroadcastJob(orderId: string) {
    if (this.queue && this.isRedisAvailable) {
      try {
        const jobs = await this.queue.getJobs(['waiting', 'delayed']);
        for (const job of jobs) {
          if (job.data.orderId === orderId) {
            await job.remove();
          }
        }
      } catch (_) {}
    }
  }
}
