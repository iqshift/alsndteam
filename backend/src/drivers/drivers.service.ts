import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { ACTIVE_DRIVER_ORDER_STATUSES, MAX_MANUAL_DRIVER_ORDERS, committedDriverBalance } from '../orders/order-capacity';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class DriversService {
  constructor(
    private prisma: PrismaService,
    private eventsGateway: EventsGateway,
  ) {}

  // ─── Driver Stats ───
  async getStats(driverId: string, period: string = 'today') {
    const now = new Date();
    let startDate = new Date();
    let endDate: Date | undefined = undefined;

    if (period === 'today') {
      startDate.setHours(0, 0, 0, 0);
    } else if (period === 'yesterday') {
      startDate.setDate(startDate.getDate() - 1);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(startDate);
      endDate.setHours(23, 59, 59, 999);
    } else if (period === 'week') {
      const day = startDate.getDay();
      const diff = startDate.getDate() - day + (day === 0 ? -6 : 1);
      startDate = new Date(startDate.setDate(diff));
      startDate.setHours(0, 0, 0, 0);
    } else if (period === 'month') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate.setHours(0, 0, 0, 0);
    }

    const whereCondition: any = {
      driverId,
      status: 'delivered',
      createdAt: {
        gte: startDate,
      },
    };

    if (endDate) {
      whereCondition.createdAt.lte = endDate;
    }

    const completedOrders = await this.prisma.order.findMany({
      where: whereCondition,
      select: {
        id: true,
        deliveryPrice: true,
        driverDeduction: true,
        createdAt: true,
      },
    });

    let totalEarnings = 0;
    for (const order of completedOrders) {
      const price = Number(order.deliveryPrice) || 0;
      const deduction = Number(order.driverDeduction) || 0;
      totalEarnings += Math.max(0, price - deduction);
    }

    return {
      period,
      completedOrdersCount: completedOrders.length,
      netEarnings: totalEarnings,
    };
  }

  // ─── Driver: Update Availability ───
  async updateAvailability(driverId: string, status: 'available' | 'offline') {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { walletBalance: true },
    });

    if (status === 'available' && driver && Number(driver.walletBalance) <= 0) {
      throw new BadRequestException('رصيدك 0 د.ع. يرجى شحن محفظتك أولاً لفتح فترة العمل واستلام الطلبات');
    }

    const updated = await this.prisma.driver.update({
      where: { id: driverId },
      data: { availabilityStatus: status },
    });

    // إرسال حدث فوري للمشرفين عبر السوكت
    this.eventsGateway.server.emit('driver_availability_changed', {
      driverId,
      status,
    });

    if (status === 'available' && updated.lat && updated.lng) {
      // البحث عن الطلبات النشطة القريبة
      try {
        const adminSettings = await this.prisma.adminSettings.findUnique({
          where: { id: 'default' },
        });
        const settings = (adminSettings?.settings as any) || {};
        const maxSearchRadius = settings.maxSearchRadius ?? 10;
        const driverDecisionDuration = settings.driverDecisionDuration ?? 30;

        const activeOrders = await this.prisma.order.findMany({
          where: {
            status: 'searching_driver',
          },
          include: {
            restaurant: true,
          },
        });

        let bestOrder = null;
        let minDistance = Infinity;

        for (const order of activeOrders) {
          const totalRequiredDeduction = Number(order.driverDeduction) + Number(order.restaurantCommission);
          if (Number(updated.walletBalance) <= 0 || Number(updated.walletBalance) < totalRequiredDeduction) continue;
          const orderVehicle = order.vehicleType === 'car' ? 'car' : 'bike';
          const driverVehicle = updated.vehicleType === 'car' ? 'car' : 'bike';
          if (orderVehicle !== driverVehicle && !updated.canAcceptBikeOrders) continue;

          // حساب المسافة
          const dist = this.calculateDistance(
            Number(order.restaurant.lat),
            Number(order.restaurant.lng),
            Number(updated.lat),
            Number(updated.lng),
          );

          if (dist <= maxSearchRadius && dist < minDistance) {
            // التحقق من عدم بث الطلب لهذا السائق من قبل
            const alreadyBroadcasted = await this.prisma.orderBroadcast.findFirst({
              where: {
                orderId: order.id,
                driverId: driverId,
              },
            });

            if (!alreadyBroadcasted) {
              minDistance = dist;
              bestOrder = order;
            }
          }
        }

        if (bestOrder) {
          // تسجيل البث في قاعدة البيانات
          await this.prisma.orderBroadcast.create({
            data: {
              orderId: bestOrder.id,
              driverId: driverId,
              tier: 1,
            },
          });

          // إرسال الطلب فوراً للسائق عبر السوكت
          this.eventsGateway.notifyDriverNewOrder(driverId, {
            orderId: bestOrder.id,
            restaurantName: bestOrder.restaurant.name,
            deliveryPrice: bestOrder.deliveryPrice,
            driverDeduction: bestOrder.driverDeduction,
            restaurantCommission: bestOrder.restaurantCommission,
            orderValue: bestOrder.orderValue,
            customerAddress: bestOrder.customerAddress,
            isFreeDelivery: bestOrder.isFreeDelivery ?? false,
            tier: 1,
            decisionDuration: driverDecisionDuration,
          });
        }
      } catch (err) {
        console.error('Error auto-dispatching order to newly online driver:', err);
      }
    }

    return updated;
  }

  // ─── Calculate Distance (Haversine formula) ───
  private calculateDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLng = (lng2 - lng1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // ─── Driver: Update Location ───
  async updateLocation(driverId: string, lat: number, lng: number) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { governorateId: true },
    });

    let governorateId = driver?.governorateId;
    if (!governorateId) {
      const activeGovs = await this.prisma.governorate.findMany({
        where: { isActive: true },
      });
      if (activeGovs.length > 0) {
        let minDist = Infinity;
        let matchedGovId = activeGovs[0].id;
        for (const gov of activeGovs) {
          const dist = this.calculateDistance(
            lat,
            lng,
            Number(gov.lat),
            Number(gov.lng),
          );
          if (dist < minDist) {
            minDist = dist;
            matchedGovId = gov.id;
          }
        }
        governorateId = matchedGovId;
      }
    }

    return this.prisma.driver.update({
      where: { id: driverId },
      data: {
        lat,
        lng,
        governorateId,
        locationUpdatedAt: new Date(),
      },
    });
  }

  // ─── Driver: Get Profile ───
  async getProfile(driverId: string) {
    let driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: {
        id: true,
        name: true,
        phone: true,
        availabilityStatus: true,
        walletBalance: true,
        status: true,
        photo: true,
        vehicleType: true,
        canAcceptBikeOrders: true,
        lat: true,
        lng: true,
        governorateId: true,
        governorate: { select: { id: true, name: true, code: true } },
      },
    });
    if (!driver) throw new NotFoundException('Driver not found');

    // إذا لم تكن المحافظة مسجلة للسائق، يتم ربطه تلقائياً بالمحافظة النشطة (مثل بغداد)
    if (!driver.governorateId) {
      const activeGovs = await this.prisma.governorate.findMany({
        where: { isActive: true },
      });
      if (activeGovs.length > 0) {
        let matchedGovId = activeGovs[0].id;
        if (driver.lat && driver.lng) {
          let minDist = Infinity;
          for (const gov of activeGovs) {
            const dist = this.calculateDistance(
              Number(driver.lat),
              Number(driver.lng),
              Number(gov.lat),
              Number(gov.lng),
            );
            if (dist < minDist) {
              minDist = dist;
              matchedGovId = gov.id;
            }
          }
        }
        await this.prisma.driver.update({
          where: { id: driverId },
          data: { governorateId: matchedGovId },
        });

        const updatedGov = await this.prisma.governorate.findUnique({
          where: { id: matchedGovId },
          select: { id: true, name: true, code: true },
        });
        driver.governorateId = matchedGovId;
        driver.governorate = updatedGov;
      }
    }
    
    const adminSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const settings = (adminSettings?.settings as any) || {};

    return {
      ...driver,
      isGovernorateSupported: !!driver.governorateId,
      unsupportedGovDriverTitle: settings.unsupportedGovDriverTitle || 'سيتم تفعيل خدمة تيم السند في محافظتك قريباً!',
      unsupportedGovDriverSub: settings.unsupportedGovDriverSub || 'حسابك نشط وجاهز. فور إطلاق خدمة التوصيل في منطقتك ستتمكن من استلام الطلبات مباشرة.',
    };
  }

  // ─── Driver: Update Photo ───
  async updatePhoto(driverId: string, photo: string) {
    return this.prisma.driver.update({
      where: { id: driverId },
      data: { photo },
    });
  }

  // ─── Admin: Update Driver Info ───
  async updateDriverByAdmin(
    driverId: string,
    data: {
      name?: string;
      phone?: string;
      password?: string;
      photo?: string;
      vehicleType?: string;
      canAcceptBikeOrders?: boolean;
    },
  ) {
    const updateData: any = {};
    if (data.name) updateData.name = data.name.trim();
    if (data.phone) updateData.phone = data.phone.trim();
    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, 10);
    }
    if (data.photo !== undefined) updateData.photo = data.photo;
    if (data.vehicleType === 'car' || data.vehicleType === 'bike') {
      updateData.vehicleType = data.vehicleType;
    }
    if (typeof data.canAcceptBikeOrders === 'boolean') {
      updateData.canAcceptBikeOrders = data.canAcceptBikeOrders;
    }

    return this.prisma.driver.update({
      where: { id: driverId },
      data: updateData,
    });
  }

  // ─── Admin: Delete Driver and all linked records ───
  async deleteDriverByAdmin(driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
    });
    if (!driver) throw new NotFoundException('السائق غير موجود');

    return this.prisma.$transaction(async (tx) => {
      const driverOrders = await tx.order.findMany({
        where: { driverId },
        select: { id: true },
      });
      const driverOrderIds = driverOrders.map((order) => order.id);

      // 1. حذف جميع رسائل الدعم الفني الخاصة بالسائق
      await tx.supportMessage.deleteMany({
        where: { driverId },
      });

      // 2. حذف جميع بثوث الطلبات المرتبطة بالسائق أو بطلباته
      await tx.orderBroadcast.deleteMany({
        where: {
          OR: [
            { driverId },
            ...(driverOrderIds.length > 0
              ? [{ orderId: { in: driverOrderIds } }]
              : []),
          ],
        },
      });

      // 3. حذف جميع معاملات المحفظة للسائق أو المرتبطة بطلباته
      await tx.walletTransaction.deleteMany({
        where: {
          OR: [
            { driverId },
            ...(driverOrderIds.length > 0
              ? [{ orderId: { in: driverOrderIds } }]
              : []),
          ],
        },
      });

      // 4. تحديث كروت الشحن التي استخدمها السائق لإلغاء ربط المستخدِم
      await tx.rechargeCode.updateMany({
        where: { usedByDriverId: driverId },
        data: { usedByDriverId: null },
      });

      // 5. حذف جميع الطلبات التي تخص السائق
      await tx.order.deleteMany({
        where: { id: { in: driverOrderIds } },
      });

      // 6. مسح توكنات الجلسة (Refresh tokens) الخاصة بالسائق
      await tx.refreshToken.deleteMany({
        where: { userId: driverId, userType: 'driver' },
      });

      // 7. حذف السائق نهائياً من قاعدة البيانات
      return tx.driver.delete({
        where: { id: driverId },
      });
    });
  }

  // ─── Admin: Get All Drivers (مع فلترة المحافظة للعزل الجغرافي) ───
  async findAll(governorateId?: string | null) {
    const where: any = {};
    if (governorateId) {
      where.governorateId = governorateId;
    }

    return this.prisma.driver.findMany({
      where,
      select: {
        id: true,
        name: true,
        phone: true,
        availabilityStatus: true,
        walletBalance: true,
        status: true,
        photo: true,
        vehicleType: true,
        canAcceptBikeOrders: true,
        lat: true,
        lng: true,
        locationUpdatedAt: true,
        createdAt: true,
        governorateId: true,
        governorate: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Admin: Get Available Drivers ───
  async findAvailable(governorateId?: string | null, includeBusyForManualAssignment = false) {
    const where: any = {
      availabilityStatus: includeBusyForManualAssignment
        ? { in: ['available', 'on_delivery'] }
        : 'available',
      status: 'active',
    };
    if (governorateId) {
      where.governorateId = governorateId;
    }

    const drivers = await this.prisma.driver.findMany({
      where,
      select: {
        id: true,
        name: true,
        phone: true,
        walletBalance: true,
        lat: true,
        lng: true,
        orders: {
          where: { status: { in: ACTIVE_DRIVER_ORDER_STATUSES } },
          select: { id: true, orderNumber: true, driverDeduction: true, restaurantCommission: true },
        },
      },
    });
    return drivers
      .filter((driver) => !includeBusyForManualAssignment || driver.orders.length < MAX_MANUAL_DRIVER_ORDERS)
      .map(({ orders, ...driver }) => ({
        ...driver,
        activeOrdersCount: orders.length,
        activeOrderNumbers: orders.map((order) => order.orderNumber),
        committedBalance: committedDriverBalance(orders),
      }));
  }

  // ─── Admin: Suspend/Activate Driver ───
  async updateStatus(driverId: string, status: string) {
    return this.prisma.driver.update({
      where: { id: driverId },
      data: { status },
    });
  }

  // ─── Admin: Get Detailed Driver View ───
  async getDriverDetailsForAdmin(driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            restaurant: { select: { name: true } },
          },
        },
        walletTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!driver) throw new NotFoundException('Driver not found');

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    // Start of week (Sunday)
    const sunday = new Date(now);
    sunday.setDate(now.getDate() - now.getDay());
    sunday.setHours(0, 0, 0, 0);
    
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const allCompletedOrders = await this.prisma.order.findMany({
      where: {
        driverId,
        status: 'delivered',
      },
      select: {
        createdAt: true,
        deliveryPrice: true,
      },
    });

    let ordersTodayCount = 0;
    let earningsToday = 0;
    let ordersWeekCount = 0;
    let earningsWeek = 0;
    let ordersMonthCount = 0;
    let earningsMonth = 0;
    let totalOrders = allCompletedOrders.length;
    let totalEarnings = 0;

    for (const order of allCompletedOrders) {
      const orderTime = new Date(order.createdAt);
      const deliveryPrice = Number(order.deliveryPrice);
      totalEarnings += deliveryPrice;

      if (orderTime >= todayStart) {
        ordersTodayCount++;
        earningsToday += deliveryPrice;
      }
      if (orderTime >= sunday) {
        ordersWeekCount++;
        earningsWeek += deliveryPrice;
      }
      if (orderTime >= monthStart) {
        ordersMonthCount++;
        earningsMonth += deliveryPrice;
      }
    }

    return {
      driver: {
        id: driver.id,
        name: driver.name,
        phone: driver.phone,
        availabilityStatus: driver.availabilityStatus,
        walletBalance: driver.walletBalance,
        status: driver.status,
        photo: driver.photo,
        vehicleType: driver.vehicleType,
        canAcceptBikeOrders: driver.canAcceptBikeOrders,
        createdAt: driver.createdAt,
      },
      stats: {
        today: { count: ordersTodayCount, earnings: earningsToday },
        week: { count: ordersWeekCount, earnings: earningsWeek },
        month: { count: ordersMonthCount, earnings: earningsMonth },
        allTime: { count: totalOrders, earnings: totalEarnings },
      },
      orders: driver.orders,
      transactions: driver.walletTransactions,
    };
  }
}
