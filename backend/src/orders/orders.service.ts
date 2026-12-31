import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto } from './dto/orders.dto';
import { ACTIVE_DRIVER_ORDER_STATUSES, MAX_AUTOMATIC_DRIVER_ORDERS, MAX_MANUAL_DRIVER_ORDERS, committedDriverBalance } from './order-capacity';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private readonly locks = new Map<string, string>();

  constructor(
    private prisma: PrismaService,
    private dispatch: DispatchService,
    private events: EventsGateway,
    private notifications: NotificationsService,
  ) {}

  // ─── Restaurant: Create Order ───
  async createOrder(restaurantId: string, dto: CreateOrderDto) {
    const zone = await this.prisma.zone.findUnique({ where: { id: dto.zoneId } });
    if (!zone || !zone.isActive) {
      throw new BadRequestException('Invalid or inactive zone');
    }

    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });
    if (!restaurant) throw new NotFoundException('Restaurant not found');
    if (restaurant.status !== 'active') {
      throw new ForbiddenException('حساب المطعم غير نشط أو في انتظار موافقة الإدارة');
    }

    const adminSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const settings = (adminSettings?.settings as any) || {};

    let defaultDriverDeduction = settings.driverDeduction ?? 500;
    let restaurantCommission = settings.restaurantCommission ?? 500;

    // جلب إعدادات محافظة المطعم المخصصة إن وجدت
    if (restaurant.governorateId) {
      const gov = await this.prisma.governorate.findUnique({
        where: { id: restaurant.governorateId },
      });
      if (gov) {
        if (gov.driverDeduction != null) defaultDriverDeduction = Number(gov.driverDeduction);
        if (gov.restaurantCommission != null) restaurantCommission = Number(gov.restaurantCommission);
      }
    }

    if (restaurant.billingMode === 'subscription') {
      const now = new Date();
      if (!restaurant.subscriptionExpiresAt || new Date(restaurant.subscriptionExpiresAt) > now) {
        restaurantCommission = 0;
      }
    }

    // Generate a unique 6-digit order number
    let orderNumber = 0;
    let exists = true;
    while (exists) {
      orderNumber = Math.floor(100000 + Math.random() * 900000); // 100000 to 999999
      const existingOrder = await this.prisma.order.findFirst({
        where: { orderNumber },
      });
      if (!existingOrder) {
        exists = false;
      }
    }

    let customerAddress = zone.name;
    if (zone.parentId) {
      const parentZone = await this.prisma.zone.findUnique({ where: { id: zone.parentId } });
      if (parentZone) {
        customerAddress = `${parentZone.name} - ${zone.name}`;
      }
    }

    // ── جلب منطقة المطعم أو الاعتماد على المنطقة الافتراضية ──
    let restaurantZoneId = restaurant.restaurantZoneId;
    if (!restaurantZoneId) {
      const defaultRZone = await this.prisma.restaurantZone.findFirst({
        where: { name: 'السيديه' },
      }) || await this.prisma.restaurantZone.findFirst();
      if (defaultRZone) {
        restaurantZoneId = defaultRZone.id;
        await this.prisma.restaurant.update({
          where: { id: restaurantId },
          data: { restaurantZoneId: defaultRZone.id },
        });
      }
    }

    // ── جلب سعر التوصيل: المخصص للمطعم أولاً ← الديناميكي للمنطقة ← الافتراضي كـ Fallback ──
    let finalDeliveryPrice: any = zone.deliveryPrice;         // Fallback: السعر الافتراضي من جدول zones
    let finalDriverDeduction: any = defaultDriverDeduction;   // Fallback: من إعدادات الأدمن

    // 1. محاولة جلب السعر المخصص للمطعم خصيصاً من جدول restaurant_custom_zone_prices
    let customPrice = await this.prisma.restaurantCustomZonePrice.findUnique({
      where: {
        restaurantId_deliveryZoneId: {
          restaurantId,
          deliveryZoneId: dto.zoneId,
        },
      },
    });

    if (!customPrice && zone.parentId) {
      customPrice = await this.prisma.restaurantCustomZonePrice.findUnique({
        where: {
          restaurantId_deliveryZoneId: {
            restaurantId,
            deliveryZoneId: zone.parentId,
          },
        },
      });
    }

    let isFreeDelivery = false;

    if (customPrice) {
      finalDeliveryPrice = customPrice.deliveryPrice;
      finalDriverDeduction = customPrice.isDriverDeductionOverridden ? customPrice.driverDeduction : defaultDriverDeduction;
      isFreeDelivery = customPrice.isFreeDelivery ?? false;
    } else if (restaurantZoneId) {
      // 2. إذا لم يوجد سعر مخصص للمطعم، نحاول جلب السعر من القالب الرئيسي لمنطقة المطعم
      let dynamicPrice = await this.prisma.restaurantZonePrice.findUnique({
        where: {
          restaurantZoneId_deliveryZoneId: {
            restaurantZoneId: restaurantZoneId,
            deliveryZoneId: dto.zoneId,
          },
        },
      });

      if (!dynamicPrice && zone.parentId) {
        dynamicPrice = await this.prisma.restaurantZonePrice.findUnique({
          where: {
            restaurantZoneId_deliveryZoneId: {
              restaurantZoneId: restaurantZoneId,
              deliveryZoneId: zone.parentId,
            },
          },
        });
      }

      if (dynamicPrice) {
        finalDeliveryPrice = dynamicPrice.deliveryPrice;
        isFreeDelivery = dynamicPrice.isFreeDelivery ?? false;
        if (dynamicPrice.isDriverDeductionOverridden) {
          finalDriverDeduction = dynamicPrice.driverDeduction;
        } else {
          finalDriverDeduction = defaultDriverDeduction;
        }
      }
    }

    const resolvedVehicleType =
      dto.vehicleType === 'car' ||
      (dto.nearestLandmark && dto.nearestLandmark.includes('سيارة'))
        ? 'car'
        : 'bike';

    const order = await this.prisma.order.create({
      data: {
        orderNumber,
        restaurantId,
        customerPhone: dto.customerPhone,
        customerAddress: customerAddress, // حفظ العنوان بصيغة (المنطقة - الحي) إن وجد قسم رئيسي تابع له
        nearestLandmark: dto.nearestLandmark,
        vehicleType: resolvedVehicleType,
        orderValue: dto.orderValue,
        zoneId: dto.zoneId,
        deliveryPrice: finalDeliveryPrice,
        driverDeduction: finalDriverDeduction,
        restaurantCommission: restaurantCommission,
        isFreeDelivery: isFreeDelivery,
        status: 'searching_driver',
        // يُنسخ governorateId من المطعم للطلب لضمان الفلترة الجغرافية السريعة
        governorateId: restaurant.governorateId ?? null,
      },
    });

    // Update zone usage
    await this.prisma.restaurantZoneUsage.upsert({
      where: {
        restaurantId_zoneId: { restaurantId, zoneId: dto.zoneId },
      },
      update: {
        usageCount: { increment: 1 },
        lastUsedAt: new Date(),
      },
      create: { restaurantId, zoneId: dto.zoneId },
    });

    // Start dispatch cycle
    this.dispatch.broadcastOrder(order.id);
    this.events.notifyAdminOrderCreated(order.governorateId);

    return order;
  }

  // ─── Restaurant: Get Orders ───
  async getRestaurantOrders(restaurantId: string) {
    return this.prisma.order.findMany({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
      include: {
        driver: { select: { id: true, name: true, phone: true, photo: true } },
        zone: { select: { name: true } },
      },
    });
  }

  // ─── Restaurant: Cancel Order ───
  async cancelOrder(restaurantId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });

    if (!order) throw new NotFoundException('Order not found');
    if (order.restaurantId !== restaurantId)
      throw new BadRequestException('Not your order');
    if (!['searching_driver', 'no_drivers_available'].includes(order.status))
      throw new BadRequestException('Cannot cancel order after a driver has accepted it');

    const cancelled = await this.prisma.order.update({
      where: { id: orderId },
      data: { status: 'cancelled', cancelledAt: new Date() },
    });

    // إلغاء jobs المعلقة في قائمة البث
    this.dispatch.cancelBroadcastJob(orderId);

    // إعلام السائقين بأن الطلب لم يعد متاحاً
    this.events.notifyOrderAccepted(orderId, null);

    // إرسال تحديث الحالة عبر Socket لتحديث واجهة المطعم
    this.events.broadcastOrderStatus(orderId, 'cancelled');

    this.logger.log(`Order ${orderId} cancelled by restaurant ${restaurantId}`);
    return cancelled;
  }

  // ─── Driver: Get My Orders ───
  async getDriverOrders(driverId: string) {
    return this.prisma.order.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            phone: true,
            lat: true,
            lng: true,
            businessType: true,
            imageUrl: true,
            restaurantZone: { select: { name: true } },
          },
        },
        zone: { select: { name: true } },
      },
    });
  }

  // ─── Driver: Get My Active Broadcasts ───
  async getDriverBroadcasts(driverId: string) {
    const broadcasts = await this.prisma.orderBroadcast.findMany({
      where: {
        driverId,
        response: null,
        order: {
          status: 'searching_driver',
        },
      },
      include: {
        order: {
          include: {
            restaurant: {
              select: {
                name: true,
                businessType: true,
                imageUrl: true,
                lat: true,
                lng: true,
                restaurantZone: { select: { name: true } },
              },
            },
            governorate: { select: { driverDecisionDuration: true } },
          },
        },
      },
    });

    const adminSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const settings = (adminSettings?.settings as any) || {};

    return broadcasts.map((b) => ({
      orderId: b.orderId,
      restaurantName: b.order.restaurant.name,
      restaurantImage: b.order.restaurant.imageUrl,
      businessType: b.order.restaurant.businessType,
      restaurantLat: Number(b.order.restaurant.lat),
      restaurantLng: Number(b.order.restaurant.lng),
      zoneName: (b.order.restaurant as any)?.restaurantZone?.name || '',
      nearestLandmark: b.order.nearestLandmark,
      vehicleType: (b.order as any).vehicleType || 'bike',
      deliveryPrice: Number(b.order.deliveryPrice),
      driverDeduction: Number(b.order.driverDeduction),
      restaurantCommission: Number(b.order.restaurantCommission),
      orderValue: Number(b.order.orderValue),
      customerAddress: b.order.customerAddress,
      isFreeDelivery: b.order.isFreeDelivery ?? false,
      tier: b.tier,
      decisionDuration: b.order.governorate?.driverDecisionDuration ?? settings.driverDecisionDuration ?? 30,
      broadcastAt: b.broadcastAt.toISOString(),
    }));
  }

  // ─── Driver: Accept Order ───
  async acceptOrder(driverId: string, orderId: string) {
    // Simple in-memory lock to prevent race conditions
    const lockKey = `order_lock:${orderId}`;
    if (this.locks.has(lockKey)) {
      throw new BadRequestException('Order is no longer available');
    }
    this.locks.set(lockKey, driverId);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        // Only an active broadcast recipient may accept a searching order.
        const driver = await tx.driver.findUnique({ where: { id: driverId } });
        if (!driver || driver.status !== 'active') {
          throw new BadRequestException('حساب الكابتن غير نشط أو تم إيقافه');
        }
        const order = await tx.order.findUnique({ where: { id: orderId } });
        if (!order || order.status !== 'searching_driver') {
          throw new BadRequestException('Order is no longer available');
        }
        const broadcast = await tx.orderBroadcast.findFirst({
          where: { orderId, driverId, response: null },
          select: { id: true },
        });
        if (!broadcast) {
          throw new BadRequestException('Order was not offered to this driver');
        }
        const requiredDeduction = Number(order.driverDeduction) + Number(order.restaurantCommission);

        // Conditional writes serialize competing acceptances across server instances.
        const claimed = await tx.order.updateMany({
          where: { id: orderId, status: 'searching_driver', driverId: null },
          data: { driverId, status: 'assigned', assignedAt: new Date() },
        });
        if (claimed.count !== 1) throw new BadRequestException('Order is no longer available');

        const available = await tx.driver.updateMany({
          where: {
            id: driverId, status: 'active', availabilityStatus: { in: ['available', 'on_delivery'] },
            walletBalance: { gte: requiredDeduction },
          },
          data: { availabilityStatus: 'on_delivery' },
        });
        if (available.count !== 1) {
          throw new BadRequestException('السائق مشغول أو رصيد المحفظة غير كافٍ');
        }
        const activeDeliveries = await tx.order.findMany({
          where: {
            driverId, status: { in: ACTIVE_DRIVER_ORDER_STATUSES },
          },
          select: { driverDeduction: true, restaurantCommission: true },
        });
        if (activeDeliveries.length > MAX_AUTOMATIC_DRIVER_ORDERS) {
          throw new BadRequestException('وصل السائق إلى الحد الأقصى للطلبات التلقائية');
        }
        const lockedDriver = await tx.driver.findUnique({ where: { id: driverId } });
        if (Number(lockedDriver.walletBalance) < committedDriverBalance(activeDeliveries)) {
          throw new BadRequestException('رصيد المحفظة لا يكفي لجميع الطلبات النشطة');
        }
        const updatedOrder = await tx.order.findUnique({ where: { id: orderId } });

        // Mark this broadcast as accepted
        await tx.orderBroadcast.updateMany({
          where: { orderId, driverId },
          data: { response: 'accepted', respondedAt: new Date() },
        });

        // Mark other pending broadcasts as expired
        await tx.orderBroadcast.updateMany({
          where: {
            orderId,
            driverId: { not: driverId },
            response: null,
          },
          data: { response: 'expired', respondedAt: new Date() },
        });

        return updatedOrder;
      });

      // Notify all other drivers that order is taken
      this.events.notifyOrderAccepted(orderId, driverId);

      // Cancel delayed job for this order
      this.dispatch.cancelBroadcastJob(orderId);

      // ── إشعار FCM: إبلاغ المطعم بقبول السائق للطلب ──
      try {
        const orderWithDriver = await this.prisma.order.findUnique({
          where: { id: orderId },
          include: { driver: { select: { name: true } } },
        });
        if (orderWithDriver) {
          await this.notifications.notifyRestaurantOrderStatus(
            orderWithDriver.restaurantId,
            orderWithDriver.orderNumber,
            'assigned',
            orderWithDriver.driver?.name,
          );
        }
      } catch (notifErr) {
        this.logger.warn(`FCM notification failed for order accept: ${notifErr.message}`);
      }

      return result;
    } finally {
      this.locks.delete(lockKey);
    }
  }

  // ─── Driver: Reject Order ───
  async rejectOrder(driverId: string, orderId: string) {
    await this.prisma.orderBroadcast.updateMany({
      where: { orderId, driverId },
      data: { response: 'rejected', respondedAt: new Date() },
    });
    return { success: true };
  }

  // ─── Driver: Update Order Status ───
  async updateOrderStatus(
    orderId: string,
    driverId: string,
    status: string,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.driverId !== driverId) throw new BadRequestException('Not your order');

    const validTransitions: Record<string, string[]> = {
      assigned: ['arrived_at_restaurant', 'cancelled'],
      arrived_at_restaurant: ['heading_to_customer'],
      heading_to_customer: ['delivered'],
    };

    if (!validTransitions[order.status]?.includes(status)) {
      throw new BadRequestException(`Cannot transition from ${order.status} to ${status}`);
    }

    const timestampField: Record<string, string> = {
      assigned: 'assignedAt',
      arrived_at_restaurant: 'arrivedRestaurantAt',
      heading_to_customer: 'pickedUpAt',
      delivered: 'deliveredAt',
      cancelled: 'cancelledAt',
    };

    const updateData: any = { status };
    if (timestampField[status]) {
      updateData[timestampField[status]] = new Date();
    }

    // Compare-and-set the order status inside the transaction. A repeated
    // delivery request can no longer create a second wallet deduction.
    await this.prisma.$transaction(async (tx) => {
      const transition = await tx.order.updateMany({
        where: { id: orderId, driverId, status: order.status },
        data: updateData,
      });
      if (transition.count !== 1) {
        throw new BadRequestException('Order status changed; refresh and try again');
      }
      if (status === 'cancelled') {
        const remainingOrder = await tx.order.findFirst({
          where: {
            driverId, id: { not: orderId },
            status: { in: ['assigned', 'arrived_at_restaurant', 'heading_to_customer'] },
          },
          select: { id: true },
        });
        if (!remainingOrder) {
          await tx.driver.updateMany({
            where: { id: driverId, availabilityStatus: 'on_delivery' },
            data: { availabilityStatus: 'available' },
          });
        }
      }
      if (status !== 'delivered') return;

      const totalDeduction = Number(order.driverDeduction) + Number(order.restaurantCommission);
      const deduction = await tx.driver.updateMany({
        where: { id: driverId, walletBalance: { gte: totalDeduction } },
        data: { walletBalance: { decrement: totalDeduction } },
      });
      if (deduction.count !== 1) {
        throw new BadRequestException('Insufficient wallet balance');
      }
      const remainingOrder = await tx.order.findFirst({
        where: {
          driverId, id: { not: orderId },
          status: { in: ['assigned', 'arrived_at_restaurant', 'heading_to_customer'] },
        },
        select: { id: true },
      });
      if (!remainingOrder) {
        await tx.driver.updateMany({
          where: { id: driverId, availabilityStatus: 'on_delivery' },
          data: { availabilityStatus: 'available' },
        });
      }
      const updatedDriver = await tx.driver.findUnique({ where: { id: driverId } });
      await tx.walletTransaction.create({
        data: {
          driverId, type: 'deduction', amount: totalDeduction,
          orderId, balanceAfter: updatedDriver.walletBalance,
        },
      });
    });

    // Broadcast status update to room
    this.events.broadcastOrderStatus(orderId, status);

    // ── إشعار FCM: إبلاغ المطعم بتحديث حالة الطلب ──
    try {
      const updatedOrder = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { driver: { select: { name: true } } },
      });
      if (updatedOrder) {
        await this.notifications.notifyRestaurantOrderStatus(
          updatedOrder.restaurantId,
          updatedOrder.orderNumber,
          status,
          updatedOrder.driver?.name,
        );
      }
    } catch (notifErr) {
      this.logger.warn(`FCM notification failed for status update: ${notifErr.message}`);
    }

    return this.prisma.order.findUnique({ where: { id: orderId } });
  }

  // ─── Admin: Get All Orders (مع تصفية المحافظة للمشرفين) ───
  async getAdminOrder(orderId: string, governorateId?: string | null) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        ...(governorateId && governorateId !== 'all' ? { governorateId } : {}),
      },
      include: {
        restaurant: { select: { id: true, name: true, phone: true } },
        driver: { select: { id: true, name: true, phone: true } },
        zone: { select: { id: true, name: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async getAllOrders(filters?: { status?: string; restaurantId?: string; driverId?: string; governorateId?: string | null }) {
    const where: any = {};
    if (filters?.governorateId && filters.governorateId !== 'all') {
      where.governorateId = filters.governorateId;
    }
    if (filters?.status) where.status = filters.status;
    if (filters?.restaurantId) where.restaurantId = filters.restaurantId;
    if (filters?.driverId) where.driverId = filters.driverId;

    return this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        restaurant: { select: { id: true, name: true, governorateId: true } },
        driver: {
          select: {
            id: true,
            name: true,
            phone: true,
            walletBalance: true,
            status: true,
            availabilityStatus: true,
            governorateId: true,
          },
        },
        zone: { select: { id: true, name: true } },
      },
    });
  }

  async getAdminOrdersPage(filters: { governorateId?: string | null; page?: number; status?: string; search?: string; date?: string }) {
    const baseWhere: any = filters.governorateId && filters.governorateId !== 'all'
      ? { governorateId: filters.governorateId }
      : {};
    const todayParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Baghdad', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const getPart = (type: string) => todayParts.find(part => part.type === type)!.value;
    const todayDate = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    const dateRows = filters.governorateId && filters.governorateId !== 'all'
      ? await this.prisma.$queryRaw<Array<{ day: string }>>`
          SELECT DISTINCT to_char((created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Baghdad', 'YYYY-MM-DD') AS day
          FROM orders WHERE governorate_id = ${filters.governorateId}
          ORDER BY day DESC
        `
      : await this.prisma.$queryRaw<Array<{ day: string }>>`
          SELECT DISTINCT to_char((created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Baghdad', 'YYYY-MM-DD') AS day
          FROM orders ORDER BY day DESC
        `;
    const dates = [todayDate, ...dateRows.map(row => row.day).filter(day => day !== todayDate)];
    const parsedDate = typeof filters.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(filters.date)
      ? new Date(`${filters.date}T12:00:00Z`) : null;
    const chosenDate = parsedDate && !Number.isNaN(parsedDate.getTime())
      && parsedDate.toISOString().slice(0, 10) === filters.date
      ? filters.date : null;
    if (chosenDate && !dates.includes(chosenDate)) {
      const insertion = dates.findIndex((day, index) => index > 0 && day < chosenDate);
      dates.splice(insertion < 0 ? dates.length : insertion, 0, chosenDate);
    }
    const requestedPage = Number.isSafeInteger(filters.page) ? filters.page! : 1;
    const pageCount = dates.length;
    const page = chosenDate ? dates.indexOf(chosenDate) + 1 : Math.min(Math.max(1, requestedPage), pageCount);
    const date = dates[page - 1];
    const start = new Date(`${date}T00:00:00+03:00`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const dayWhere: any = { ...baseWhere, createdAt: { gte: start, lt: end } };
    const where: any = { ...dayWhere };
    if (filters.status && filters.status !== 'all') where.status = filters.status;
    const search = filters.search?.trim().slice(0, 100);
    if (search) {
      where.OR = [
        { customerPhone: { contains: search } },
        { restaurant: { name: { contains: search, mode: 'insensitive' } } },
        { zone: { name: { contains: search, mode: 'insensitive' } } },
        { driver: { name: { contains: search, mode: 'insensitive' } } },
      ];
      if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(search)) where.OR.push({ id: search });
    }
    const [total, dayTotal, filteredTotal, statusCounts] = await Promise.all([
      this.prisma.order.count({ where: baseWhere }),
      this.prisma.order.count({ where: dayWhere }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
    ]);
    const items = await this.prisma.order.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        restaurant: { select: { id: true, name: true, governorateId: true } },
        driver: { select: { id: true, name: true, phone: true, walletBalance: true, status: true, availabilityStatus: true, governorateId: true } },
        zone: { select: { id: true, name: true } },
      },
    });
    const counts = Object.fromEntries(statusCounts.map(row => [row.status, row._count._all]));
    return {
      items,
      total,
      dayTotal,
      filteredTotal,
      page,
      pageCount,
      date,
      todayDate,
      dates,
      stats: {
        active: ['searching_driver', 'assigned', 'arrived_at_restaurant', 'heading_to_customer'].reduce((sum, status) => sum + (counts[status] || 0), 0),
        delivered: counts.delivered || 0,
        cancelled: counts.cancelled || 0,
      },
    };
  }

  // ─── Admin: Transfer an active order without changing its delivery state ───
  async transferOrder(orderId: string, driverId: string, adminId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { restaurant: { select: { governorateId: true } } },
      });
      if (!order || !order.driverId ||
          !['assigned', 'arrived_at_restaurant', 'heading_to_customer'].includes(order.status)) {
        throw new BadRequestException('يمكن تحويل الطلبات النشطة المسندة إلى سائق فقط');
      }
      if (order.driverId === driverId) {
        throw new BadRequestException('الطلب مسند بالفعل إلى هذا السائق');
      }

      const currentDriver = await tx.driver.findUnique({ where: { id: order.driverId } });
      const targetDriver = await tx.driver.findUnique({ where: { id: driverId } });
      if (!targetDriver || targetDriver.status !== 'active' || targetDriver.availabilityStatus !== 'available') {
        throw new BadRequestException('السائق الجديد غير متاح');
      }
      const governorateId = order.governorateId ?? order.restaurant.governorateId ?? currentDriver?.governorateId;
      if (governorateId && targetDriver.governorateId !== governorateId) {
        throw new BadRequestException('السائق الجديد خارج محافظة الطلب');
      }
      const requiredBalance = Number(order.driverDeduction) + Number(order.restaurantCommission);
      if (Number(targetDriver.walletBalance) < requiredBalance) {
        throw new BadRequestException('رصيد السائق الجديد غير كافٍ');
      }
      const anotherDelivery = await tx.order.findFirst({
        where: {
          driverId, id: { not: orderId },
          status: { in: ['assigned', 'arrived_at_restaurant', 'heading_to_customer'] },
        },
        select: { id: true },
      });
      if (anotherDelivery) throw new BadRequestException('لدى السائق الجديد طلب قيد التوصيل');

      // Both conditional writes are required: a competing status change or
      // assignment must roll back the whole transfer rather than split ownership.
      const claimed = await tx.order.updateMany({
        where: { id: orderId, driverId: order.driverId, status: order.status },
        data: { driverId, assignedManually: true, assignedByAdminId: adminId },
      });
      if (claimed.count !== 1) throw new BadRequestException('تغير الطلب؛ حدّث الصفحة ثم حاول مجدداً');
      const reserved = await tx.driver.updateMany({
        where: {
          id: driverId, status: 'active', availabilityStatus: 'available',
          walletBalance: { gte: requiredBalance },
        },
        data: { availabilityStatus: 'on_delivery' },
      });
      if (reserved.count !== 1) throw new BadRequestException('السائق الجديد لم يعد متاحاً');

      const otherCurrentOrder = await tx.order.findFirst({
        where: {
          driverId: order.driverId, id: { not: orderId },
          status: { in: ['assigned', 'arrived_at_restaurant', 'heading_to_customer'] },
        },
        select: { id: true },
      });
      if (!otherCurrentOrder) {
        await tx.driver.updateMany({
          where: { id: order.driverId, availabilityStatus: 'on_delivery' },
          data: { availabilityStatus: 'available' },
        });
      }
      await tx.auditLog.create({
        data: {
          actorType: 'admin', actorId: adminId,
          action: 'order.transferred', entityType: 'order', entityId: orderId,
          metadata: {
            previousDriverId: order.driverId,
            newDriverId: driverId,
            status: order.status,
          },
        },
      });
      return {
        previousDriverId: order.driverId,
        order: await tx.order.findUnique({ where: { id: orderId } }),
      };
    });

    try {
      this.events.notifyOrderTransferred(orderId, result.previousDriverId, driverId, result.order.status);
    } catch (error) {
      this.logger.warn(`Socket transfer notification failed for ${orderId}: ${error.message}`);
    }
    try {
      const driver = await this.prisma.driver.findUnique({
        where: { id: driverId }, select: { fcmToken: true },
      });
      if (driver?.fcmToken) {
        await this.notifications.sendToToken(
          driver.fcmToken,
          `تم تحويل الطلب #${result.order.orderNumber ?? ''} إليك`,
          'افتح التطبيق لعرض حالة الطلب وبيانات الزبون',
          undefined,
          { type: 'order_transferred', orderId },
        );
      }
    } catch (error) {
      this.logger.warn(`FCM transfer notification failed for ${driverId}: ${error.message}`);
    }
    return result.order;
  }

  // ─── Admin: Manually Assign ───
  async manuallyAssign(orderId: string, driverId: string, adminId: string) {
    const lockKey = `order_lock:${orderId}`;

    // Simple in-memory lock
    if (this.locks.has(lockKey)) {
      throw new BadRequestException('Order is currently being processed');
    }
    this.locks.set(lockKey, adminId);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({ where: { id: orderId } });
        if (!order || !['searching_driver', 'no_drivers_available'].includes(order.status)) {
          throw new BadRequestException('Order cannot be assigned');
        }

        const driver = await tx.driver.findUnique({ where: { id: driverId } });
        if (!driver || driver.status !== 'active') {
          throw new BadRequestException('Driver not available');
        }

        // Lock the driver row before counting commitments. Parallel accepts and
        // manual assignments must not both pass the capacity check.
        const reserved = await tx.driver.updateMany({
          where: {
            id: driverId,
            status: 'active',
            availabilityStatus: { in: ['available', 'on_delivery'] },
          },
          data: { availabilityStatus: 'on_delivery' },
        });
        if (reserved.count !== 1) {
          throw new BadRequestException('السائق غير متاح للتعيين');
        }
        const activeDeliveries = await tx.order.findMany({
          where: { driverId, status: { in: ACTIVE_DRIVER_ORDER_STATUSES } },
          select: { driverDeduction: true, restaurantCommission: true },
        });
        if (activeDeliveries.length >= MAX_MANUAL_DRIVER_ORDERS) {
          throw new BadRequestException('وصل السائق إلى الحد الأقصى للتعيين اليدوي');
        }
        const requiredDeduction = Number(order.driverDeduction) + Number(order.restaurantCommission);
        const lockedDriver = await tx.driver.findUnique({ where: { id: driverId } });
        if (Number(lockedDriver.walletBalance) < committedDriverBalance(activeDeliveries) + requiredDeduction) {
          throw new BadRequestException('رصيد المحفظة لا يكفي لجميع الطلبات النشطة');
        }

        const claimed = await tx.order.updateMany({
          where: {
            id: orderId,
            driverId: null,
            status: { in: ['searching_driver', 'no_drivers_available'] },
          },
          data: {
            driverId,
            status: 'assigned',
            assignedManually: true,
            assignedByAdminId: adminId,
            assignedAt: new Date(),
          },
        });
        if (claimed.count !== 1) {
          throw new BadRequestException('Order is no longer available');
        }

        // Expire all pending broadcasts
        await tx.orderBroadcast.updateMany({
          where: { orderId, response: null },
          data: { response: 'expired', respondedAt: new Date() },
        });

        // Log audit
        await tx.auditLog.create({
          data: {
            actorType: 'admin',
            actorId: adminId,
            action: 'order.manually_assigned',
            entityType: 'order',
            entityId: orderId,
            metadata: { driverId },
          },
        });

        return tx.order.findUnique({ where: { id: orderId } });
      });

      this.events.notifyOrderAccepted(orderId, driverId);
      this.dispatch.cancelBroadcastJob(orderId);

      // The target driver was not subscribed to this order before manual
      // assignment. Prompt their existing app to reload the full order list.
      try {
        this.events.notifyDriverAssigned(orderId, driverId, 'assigned');
      } catch (error) {
        this.logger.warn(`Socket manual assignment notification failed for ${driverId}: ${error.message}`);
      }

      // Notify the restaurant and the newly assigned driver independently.
      try {
        const assignedOrder = await this.prisma.order.findUnique({
          where: { id: orderId },
          include: { driver: { select: { name: true, fcmToken: true } } },
        });
        if (assignedOrder) {
          try {
            await this.notifications.notifyRestaurantOrderStatus(
              assignedOrder.restaurantId,
              assignedOrder.orderNumber,
              'assigned',
              assignedOrder.driver?.name,
            );
          } catch (error) {
            this.logger.warn(`Restaurant FCM manual assignment failed for ${orderId}: ${error.message}`);
          }
          if (assignedOrder.driver?.fcmToken) {
            try {
              await this.notifications.sendToToken(
                assignedOrder.driver.fcmToken,
                `تم تعيين الطلب #${assignedOrder.orderNumber ?? ''} إليك`,
                'افتح التطبيق لعرض تفاصيل الطلب',
                undefined,
                { type: 'order_assigned', orderId },
              );
            } catch (error) {
              this.logger.warn(`Driver FCM manual assignment failed for ${driverId}: ${error.message}`);
            }
          }
        }
      } catch (notifErr) {
        this.logger.warn(`Manual assignment notification lookup failed for ${orderId}: ${notifErr.message}`);
      }

      return result;
    } catch (error) {
      this.locks.delete(lockKey);
      throw error;
    }
  }

  // ─── Admin: Cancel Active Order ───
  async adminCancelOrder(orderId: string, adminId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { driver: true, restaurant: true },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (['delivered', 'cancelled'].includes(order.status)) {
      throw new BadRequestException('Cannot cancel an already completed or cancelled order');
    }

    const cancelledOrder = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'cancelled',
          cancelledAt: new Date(),
        },
      });

      // If driver was assigned, free up availability if no other active deliveries
      if (order.driverId) {
        const activeOrders = await tx.order.findFirst({
          where: {
            driverId: order.driverId,
            id: { not: orderId },
            status: { in: ['assigned', 'arrived_at_restaurant', 'heading_to_customer'] },
          },
        });

        if (!activeOrders) {
          await tx.driver.update({
            where: { id: order.driverId },
            data: { availabilityStatus: 'available' },
          });
        }
      }

      // Expire pending broadcasts
      await tx.orderBroadcast.updateMany({
        where: { orderId, response: null },
        data: { response: 'expired', respondedAt: new Date() },
      });

      // Create Audit Log
      await tx.auditLog.create({
        data: {
          actorType: 'admin',
          actorId: adminId,
          action: 'order.admin_cancelled',
          entityType: 'order',
          entityId: orderId,
          metadata: {
            previousStatus: order.status,
            driverId: order.driverId,
            restaurantId: order.restaurantId,
          },
        },
      });

      return updated;
    });

    // Cancel queued broadcast jobs
    this.dispatch.cancelBroadcastJob(orderId);

    // Notify drivers that order is no longer available if in broadcast
    this.events.notifyOrderAccepted(orderId, null);

    // Broadcast order status change to order room (subscribers include restaurant & assigned driver)
    this.events.broadcastOrderStatus(orderId, 'cancelled');

    // Send FCM Notifications
    try {
      if (order.restaurantId) {
        await this.notifications.notifyRestaurantOrderStatus(
          order.restaurantId,
          order.orderNumber,
          'cancelled',
        );
      }
    } catch (notifErr) {
      this.logger.warn(`Failed sending FCM notification for admin order cancel: ${notifErr.message}`);
    }

    return cancelledOrder;
  }
}
