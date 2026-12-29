import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getSummary(from: string, to: string, governorateId?: string | null) {
    if (!governorateId) {
      return {
        totalOrders: 0,
        deliveredOrders: 0,
        cancelledOrders: 0,
        totalDeliveryRevenue: 0,
        totalDriverDeductions: 0,
        totalRestaurantCommissions: 0,
        avgDeliveryTime: 0,
      };
    }

    const govFilter = this.prisma.$queryRaw<any[]>`
          SELECT
            COUNT(*)::int as total_orders,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0)::int as delivered_orders,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0)::int as cancelled_orders,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN delivery_price ELSE 0 END), 0)::float as total_delivery_revenue,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN driver_deduction ELSE 0 END), 0)::float as total_driver_deductions,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN restaurant_commission ELSE 0 END), 0)::float as total_restaurant_commissions,
            COALESCE(
              AVG(CASE WHEN status = 'delivered' AND delivered_at IS NOT NULL THEN EXTRACT(EPOCH FROM (delivered_at - created_at)) / 60 ELSE NULL END),
              0
            )::float as avg_delivery_time_minutes
          FROM orders
          WHERE created_at >= ${from}::timestamptz
            AND created_at <= ${to}::timestamptz + INTERVAL '1 day'
            AND governorate_id = ${governorateId}
        `;

    const result = await govFilter;
    const row = result[0] || {};
    return {
      totalOrders: Number(row.total_orders || 0),
      deliveredOrders: Number(row.delivered_orders || 0),
      cancelledOrders: Number(row.cancelled_orders || 0),
      totalDeliveryRevenue: Number(row.total_delivery_revenue || 0),
      totalDriverDeductions: Number(row.total_driver_deductions || 0),
      totalRestaurantCommissions: Number(row.total_restaurant_commissions || 0),
      avgDeliveryTime: Math.round(Number(row.avg_delivery_time_minutes || 0)),
    };
  }

  async getDriversReport(from: string, to: string, governorateId?: string | null) {
    if (!governorateId) return [];

    return this.prisma.$queryRaw`
      SELECT
        d.id,
        d.name,
        d.phone,
        COUNT(o.id)::int as "totalDeliveries",
        COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN o.driver_deduction ELSE 0 END), 0)::float as "totalEarned",
        COALESCE(
          AVG(CASE WHEN o.status = 'delivered' AND o.delivered_at IS NOT NULL THEN EXTRACT(EPOCH FROM (o.delivered_at - o.created_at)) / 60 ELSE NULL END),
          0
        )::float as "avgDeliveryTime"
      FROM drivers d
      INNER JOIN orders o ON o.driver_id = d.id
      WHERE o.created_at >= ${from}::timestamptz
        AND o.created_at <= ${to}::timestamptz + INTERVAL '1 day'
        AND o.governorate_id = ${governorateId}
      GROUP BY d.id, d.name, d.phone
      ORDER BY "totalDeliveries" DESC
    `;
  }

  async getRestaurantsReport(from: string, to: string, governorateId?: string | null) {
    if (!governorateId) return [];

    return this.prisma.$queryRaw`
      SELECT
        r.id,
        r.name,
        r.phone,
        r.billing_mode as "billingMode",
        COUNT(o.id)::int as "totalOrders",
        COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN 1 ELSE 0 END), 0)::int as "deliveredOrders",
        COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN o.delivery_price ELSE 0 END), 0)::float as "totalDeliveryPrice",
        COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN o.restaurant_commission ELSE 0 END), 0)::float as "totalCommissions"
      FROM restaurants r
      INNER JOIN orders o ON o.restaurant_id = r.id
      WHERE o.created_at >= ${from}::timestamptz
        AND o.created_at <= ${to}::timestamptz + INTERVAL '1 day'
        AND o.governorate_id = ${governorateId}
      GROUP BY r.id, r.name, r.phone, r.billing_mode
      ORDER BY "totalOrders" DESC
    `;
  }

  async getZonesReport(from: string, to: string, governorateId?: string | null) {
    if (!governorateId) return [];

    return this.prisma.$queryRaw`
      SELECT
        z.id,
        z.name,
        COUNT(o.id)::int as "totalOrders",
        COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN o.delivery_price ELSE 0 END), 0)::float as "totalRevenue"
      FROM zones z
      INNER JOIN orders o ON o.zone_id = z.id
      WHERE o.created_at >= ${from}::timestamptz
        AND o.created_at <= ${to}::timestamptz + INTERVAL '1 day'
        AND o.governorate_id = ${governorateId}
      GROUP BY z.id, z.name
      ORDER BY "totalOrders" DESC
    `;
  }

  async getPlatformRevenue(from?: string, to?: string, governorateId?: string | null) {
    const adminSettings = await this.prisma.adminSettings.findUnique({ where: { id: 'default' } });
    const settings = (adminSettings?.settings as any) || {};
    const configuredStart = settings.platformRevenueStartAt ? new Date(settings.platformRevenueStartAt) : null;
    const revenueStartAt = configuredStart && !Number.isNaN(configuredStart.getTime()) ? configuredStart : null;
    const orderWhere: any = {};
    const codeWhere: any = {};
    const txWhere: any = { type: 'deduction' };
    const subWhere: any = {};

    if (revenueStartAt || (from && to)) {
      const requestedStart = from && to ? new Date(from) : null;
      const startDate = revenueStartAt && (!requestedStart || revenueStartAt > requestedStart)
        ? revenueStartAt : requestedStart;
      const dateFilter: any = { gte: startDate };
      if (from && to) {
        const endDate = new Date(to);
        endDate.setHours(23, 59, 59, 999);
        dateFilter.lte = endDate;
      }
      orderWhere.createdAt = dateFilter;
      codeWhere.createdAt = dateFilter;
      txWhere.createdAt = dateFilter;
      subWhere.createdAt = dateFilter;
    }

    // العزل الجغرافي: مدير المحافظة يرى فقط بيانات كروت الشحن والاستقطاعات والاشتراكات الخاصة بمحافظته
    if (governorateId) {
      orderWhere.governorateId = governorateId;
      txWhere.driver = { governorateId };
      subWhere.restaurant = { governorateId };

      codeWhere.createdByEmployee = { governorateId };
    }

    // 1. Fetch Orders
    const orders = await this.prisma.order.findMany({
      where: {
        ...orderWhere,
        OR: [
          { status: 'delivered' },
          { deliveryPrice: { gt: 0 } },
          { driverDeduction: { gt: 0 } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderNumber: true,
        deliveryPrice: true,
        driverDeduction: true,
        restaurantCommission: true,
        createdAt: true,
        restaurant: { select: { id: true, name: true } },
        driver: { select: { id: true, name: true, phone: true } },
        zone: { select: { id: true, name: true } },
      },
    });

    // 2. Fetch Recharge Codes & Wallet Recharge Transactions
    const rechargeCodes = await this.prisma.rechargeCode.findMany({
      where: codeWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        createdByEmployee: {
          select: { id: true, name: true },
        },
      },
    });

    const rechargeTxWhere: any = { type: 'recharge' };
    if (orderWhere.createdAt) rechargeTxWhere.createdAt = orderWhere.createdAt;
    if (governorateId) {
      rechargeTxWhere.rechargeCode = {
        createdByEmployee: { governorateId },
      };
    }

    const rechargeTransactions = await this.prisma.walletTransaction.findMany({
      where: rechargeTxWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        driver: { select: { id: true, name: true, phone: true, governorateId: true } },
        rechargeCode: { include: { createdByEmployee: { select: { id: true, name: true } } } },
      },
    });

    const driverIds = rechargeCodes
      .map((c) => c.usedByDriverId)
      .filter((id): id is string => Boolean(id));

    const drivers = driverIds.length > 0
      ? await this.prisma.driver.findMany({
          where: { id: { in: driverIds } },
          select: { id: true, name: true, phone: true },
        })
      : [];

    const driverMap = new Map(drivers.map((d) => [d.id, d]));

    // 3. Fetch Driver Wallet Deductions (WalletTransaction table)
    const walletDeductions = await this.prisma.walletTransaction.findMany({
      where: txWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        driver: { select: { id: true, name: true, phone: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            restaurantCommission: true,
            driverDeduction: true,
            deliveryPrice: true,
            restaurant: { select: { id: true, name: true } },
            zone: { select: { id: true, name: true } },
          },
        },
      },
    });

    const subscriptions = await this.prisma.restaurantSubscription.findMany({
      where: subWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        restaurant: { select: { id: true, name: true, phone: true, businessType: true } },
      },
    });

    // Fetch System Settings for default ratio
    const defaultDriverD = settings.driverDeduction ?? 500;
    const defaultRestC = settings.restaurantCommission ?? 500;

    let rechargeCodesRevenue = 0;
    if (rechargeTransactions.length > 0) {
      rechargeCodesRevenue = rechargeTransactions.reduce((acc, curr) => acc + Number(curr.amount), 0);
    } else {
      rechargeCodes.forEach((c) => {
        if (c.isUsed) {
          rechargeCodesRevenue += Number(c.value);
        }
      });
    }

    let subscriptionRevenue = 0;
    subscriptions.forEach((s) => {
      subscriptionRevenue += Number(s.amount);
    });

    let restaurantCommissions = 0;
    let driverDeductions = 0;

    // Process Orders
    orders.forEach((o) => {
      restaurantCommissions += Number(o.restaurantCommission || o.deliveryPrice || 0);
      driverDeductions += Number(o.driverDeduction || 0);
    });

    // Process Wallet Deductions (which combine Driver Deduction + Restaurant Commission)
    const deductionLogs = walletDeductions.map((tx) => {
      const amt = Number(tx.amount);
      let restComm = 0;
      let drivDed = 0;

      if (tx.order) {
        restComm = Number(tx.order.restaurantCommission || tx.order.deliveryPrice || 0);
        drivDed = Number(tx.order.driverDeduction || 0);
        if (restComm === 0 && drivDed === 0) {
          restComm = amt / 2;
          drivDed = amt / 2;
        }
      } else {
        if (defaultDriverD + defaultRestC > 0) {
          const ratio = defaultRestC / (defaultDriverD + defaultRestC);
          restComm = Math.round(amt * ratio);
          drivDed = amt - restComm;
        } else {
          restComm = Math.round(amt / 2);
          drivDed = amt - restComm;
        }
      }

      restaurantCommissions += restComm;
      driverDeductions += drivDed;

      return {
        id: tx.id,
        type: 'driver_deduction' as const,
        orderNumber: tx.order?.orderNumber || null,
        driver: tx.driver ? { id: tx.driver.id, name: tx.driver.name, phone: tx.driver.phone } : null,
        restaurantName: tx.order?.restaurant?.name || 'عمولة توصيل (مستقطعة عبر المحفظة)',
        zoneName: tx.order?.zone?.name || 'عموم بغداد',
        restaurantCommission: restComm,
        driverDeduction: drivDed,
        totalOrderRevenue: amt,
        createdAt: tx.createdAt,
      };
    });

    const subscriptionLogs = subscriptions.map((s) => {
      return {
        id: s.id,
        type: 'subscription' as const,
        planType: (s as any).planType || 'subscription',
        amount: Number(s.amount),
        restaurantName: s.restaurant?.name || 'غير معروف',
        restaurantPhone: s.restaurant?.phone || '',
        businessType: s.restaurant?.businessType || 'مطعم',
        proofUrl: (s as any).proofUrl || null,
        adminName: (s as any).adminName || 'الأدمن',
        expiresAt: s.expiresAt,
        notes: s.notes,
        createdAt: s.createdAt,
      };
    });

    // ─── إجمالي أرباح المنصة الحقيقية ───
    // الأرباح الحقيقية = كروت الشحن + رسوم التفعيل + الاشتراكات فقط.
    // خصومات محافظ السائقين، سواء كانت استقطاع السائق أو عمولة الطلب، معلومات تشغيلية ولا تُضاف هنا.
    const totalRevenue = rechargeCodesRevenue + subscriptionRevenue;

    // معلومات إضافية (للعرض فقط، لا تُضاف للأرباح الحقيقية)
    const netDeductionsInfo = driverDeductions + restaurantCommissions;

    const rechargeLogs = rechargeTransactions.length > 0
      ? rechargeTransactions.map((tx) => ({
          id: tx.id,
          type: 'recharge_code' as const,
          amount: Number(tx.amount),
          code: tx.rechargeCode?.code || 'شحن كرت محفظة',
          isUsed: true,
          createdByEmployee: tx.rechargeCode?.createdByEmployee
            ? { id: tx.rechargeCode.createdByEmployee.id, name: tx.rechargeCode.createdByEmployee.name }
            : { id: 'admin', name: 'الأدمن الرئيسي' },
          usedByDriver: tx.driver
            ? { id: tx.driver.id, name: tx.driver.name, phone: tx.driver.phone }
            : null,
          createdAt: tx.createdAt,
          usedAt: tx.createdAt,
        }))
      : rechargeCodes.map((c) => {
          const driver = c.usedByDriverId ? driverMap.get(c.usedByDriverId) || null : null;
          return {
            id: c.id,
            type: 'recharge_code' as const,
            amount: Number(c.value),
            code: c.code,
            isUsed: c.isUsed,
            createdByEmployee: c.createdByEmployee
              ? { id: c.createdByEmployee.id, name: c.createdByEmployee.name }
              : { id: 'admin', name: 'الأدمن الرئيسي' },
            usedByDriver: driver
              ? { id: driver.id, name: driver.name, phone: driver.phone }
              : null,
            createdAt: c.createdAt,
            usedAt: c.usedAt,
          };
        });

    const orderLogs = orders.map((o) => {
      const comm = Number(o.restaurantCommission || o.deliveryPrice || 0);
      const ded = Number(o.driverDeduction || 0);
      return {
        id: o.id,
        type: 'order' as const,
        orderNumber: o.orderNumber,
        driver: o.driver ? { id: o.driver.id, name: o.driver.name, phone: o.driver.phone } : null,
        restaurantName: o.restaurant?.name || 'غير معروف',
        zoneName: o.zone?.name || 'غير محدد',
        restaurantCommission: comm,
        driverDeduction: ded,
        totalOrderRevenue: comm + ded,
        createdAt: o.createdAt,
      };
    });

    const combinedOrderAndDeductionLogs = [...orderLogs, ...deductionLogs];

    return {
      summary: {
        totalRevenue,
        revenueStartAt: revenueStartAt?.toISOString() || null,
        rechargeCodesRevenue,
        restaurantCommissions,
        driverDeductions,
        netDeductionsInfo,
        subscriptionRevenue,
        totalSubscriptionsCount: subscriptions.length,
        totalRechargeCodesCount: rechargeTransactions.length > 0 ? rechargeTransactions.length : rechargeCodes.length,
        usedRechargeCodesCount: rechargeTransactions.length > 0 ? rechargeTransactions.length : rechargeCodes.filter((c) => c.isUsed).length,
        totalDeliveredOrdersCount: orders.length > 0 ? orders.length : walletDeductions.length,
      },
      rechargeLogs,
      orderLogs: combinedOrderAndDeductionLogs,
      deductionLogs,
      subscriptionLogs,
    };
  }
}
