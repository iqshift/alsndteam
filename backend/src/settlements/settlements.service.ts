import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SettlementsService {
  constructor(private prisma: PrismaService) {}

  // ─── جلب أرصدة المشرفين وتفاصيل الدورة الحالية (للسوبر أدمن) ───
  async getSupervisorsBalances() {
    // 1. جلب كافة المحافظات المعرفة بالمنصة
    const governorates = await this.prisma.governorate.findMany({
      orderBy: { name: 'asc' },
    });

    // 2. جلب جميع المشرفين والموظفين المرتبطين بمحافظات (بدون تقييد بشرط role === 'admin')
    const supervisors = await this.prisma.admin.findMany({
      where: {
        governorateId: { not: null },
      },
      include: {
        governorate: true,
        supervisorBalance: true,
      },
    });

    const results = [];
    const assignedGovIds = new Set<string>();

    for (const sup of supervisors) {
      if (!sup.governorateId) continue;
      assignedGovIds.add(sup.governorateId);

      let balance = sup.supervisorBalance;
      if (!balance) {
        balance = await this.prisma.supervisorBalance.create({
          data: {
            adminId: sup.id,
            governorateId: sup.governorateId,
            collectedCash: 0,
          },
        });
      }

      const lastSettledAt = balance.lastSettledAt;
      const breakdown = await this.getCurrentCycleBreakdown(sup.id, sup.governorateId, lastSettledAt);

      // الكاش المستحق = الدين المرحل من آخر تسوية + العمليات الفعلية في الدورة الحالية.
      // لا نعتمد على الرصيد المتراكم وحده لأنه قد يحتوي أرقاماً قديمة أو كروت غير مستخدمة.
      const carriedDebt = await this.getLatestCarriedDebt(sup.id);
      const collectedCash = carriedDebt + breakdown.totalVolume;

      results.push({
        supervisorId: sup.id,
        supervisorName: sup.name,
        supervisorPhone: sup.phone,
        governorateId: sup.governorateId,
        governorateName: sup.governorate?.name || 'غير محدد',
        collectedCash,
        lastSettledAt: lastSettledAt,
        breakdown: {
          ...breakdown,
          carriedDebt,
        },
      });
    }

    // المحافظات التي بها مبيعات وإيرادات مفعلة ولكن لم يُربط بها حساب مشرف بعد:
    for (const gov of governorates) {
      if (!assignedGovIds.has(gov.id)) {
        const breakdown = await this.getCurrentCycleBreakdown('', gov.id, null);
        if (breakdown.totalVolume > 0) {
          results.push({
            supervisorId: `gov-${gov.id}`,
            supervisorName: `مشرف ${gov.name} (عام)`,
            supervisorPhone: '—',
            governorateId: gov.id,
            governorateName: gov.name,
            collectedCash: breakdown.totalVolume,
            lastSettledAt: null,
            breakdown,
          });
        }
      }
    }

    return results;
  }

  // ─── جلب رصيد المشرف المسجل الدخول وتفاصيله الحالية ───
  async getSupervisorBalance(adminId: string) {
    const supervisor = await this.prisma.admin.findUnique({
      where: { id: adminId },
      include: { governorate: true, supervisorBalance: true },
    });

    if (!supervisor || !supervisor.governorateId) {
      throw new NotFoundException('المشرف غير موجود أو غير مرتبط بمحافظة');
    }

    let balance = supervisor.supervisorBalance;
    if (!balance) {
      balance = await this.prisma.supervisorBalance.create({
        data: {
          adminId: supervisor.id,
          governorateId: supervisor.governorateId,
          collectedCash: 0,
        },
      });
    }

    const breakdown = await this.getCurrentCycleBreakdown(adminId, supervisor.governorateId, balance.lastSettledAt);
    const carriedDebt = await this.getLatestCarriedDebt(adminId);
    const collectedCash = carriedDebt + breakdown.totalVolume;

    return {
      supervisorId: supervisor.id,
      supervisorName: supervisor.name,
      governorateName: supervisor.governorate?.name || 'غير محدد',
      collectedCash,
      lastSettledAt: balance.lastSettledAt,
      breakdown: {
        ...breakdown,
        carriedDebt,
      },
    };
  }

  // ─── إجراء عملية تسوية مالية وتصفير (للسوبر أدمن) ───
  async settleSupervisor(superAdminId: string, data: { adminId: string; amountPaid: number; notes?: string }) {
    const { adminId, amountPaid, notes } = data;

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. جلب حساب الذمة الجاري للمشرف
      let balance = await tx.supervisorBalance.findUnique({
        where: { adminId },
        include: { admin: true },
      });

      if (!balance) {
        // فحص وجود حساب أدمن كـ Fallback
        const adminObj = await tx.admin.findUnique({ where: { id: adminId } });
        if (!adminObj || !adminObj.governorateId) {
          throw new NotFoundException('حساب المشرف أو المحافظة غير موجود');
        }
        balance = await tx.supervisorBalance.create({
          data: {
            adminId,
            governorateId: adminObj.governorateId,
            collectedCash: 0,
          },
          include: { admin: true },
        });
      }

      const breakdown = await this.getCurrentCycleBreakdown(adminId, balance.governorateId, balance.lastSettledAt);
      const lastSettlement = await tx.governorateSettlement.findFirst({
        where: { adminId },
        orderBy: { createdAt: 'desc' },
        select: { debtCarriedForward: true },
      });
      const carriedDebt = Number(lastSettlement?.debtCarriedForward || 0);
      const collectedCash = carriedDebt + breakdown.totalVolume;
      const amountDue = collectedCash;
      const debtCarriedForward = amountDue - amountPaid;

      if (debtCarriedForward < 0) {
        throw new BadRequestException('المبلغ المدفوع أكبر من إجمالي الكاش المستحق بذمة المشرف');
      }

      // 2. توليد رقم تسوية فريد
      const count = await tx.governorateSettlement.count();
      const settlementNumber = `SET-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

      // 3. إنشاء سجل التسوية المؤرشف
      const settlement = await tx.governorateSettlement.create({
        data: {
          settlementNumber,
          governorateId: balance.governorateId,
          adminId,
          superAdminId,
          amountDue,
          amountPaid,
          debtCarriedForward,
          cardSalesVolume: breakdown.cardSalesVolume,
          manualRechargeVolume: breakdown.manualRechargeVolume,
          restaurantFeesVolume: breakdown.restaurantFeesVolume,
          notes,
        },
      });

      // 4. تصفير وتحديث حساب الذمة الجارية للمشرف (وترحيل الديون المتبقية ككاش متراكم للدورة التالية)
      await tx.supervisorBalance.update({
        where: { adminId },
        data: {
          collectedCash: debtCarriedForward,
          lastSettledAt: new Date(),
        },
      });

      return settlement;
    });

    return result;
  }

  // ─── تسجيل دفعة نقدية محصلة من مطعم (واشتراك/عمولة) بواسطة المشرف ───
  async recordRestaurantPayment(adminId: string, data: { restaurantId: string; amount: number; notes?: string }) {
    const { restaurantId, amount, notes } = data;

    // 1. التأكد من تبعية المطعم لمحافظة المشرف
    const supervisor = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!supervisor || !supervisor.governorateId) {
      throw new BadRequestException('المشرف غير مرتبط بمحافظة');
    }

    const restaurant = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (!restaurant) {
      throw new NotFoundException('المطعم غير موجود');
    }

    if (restaurant.governorateId !== supervisor.governorateId && supervisor.role !== 'super_admin') {
      throw new BadRequestException('لا يمكنك تحصيل أموال من مطعم خارج محافظتك');
    }

    // 2. تحديث رصيد الكاش بذمة المشرف الجاري
    const balance = await this.prisma.supervisorBalance.findUnique({ where: { adminId } });
    if (!balance) {
      await this.prisma.supervisorBalance.create({
        data: {
          adminId,
          governorateId: supervisor.governorateId,
          collectedCash: amount,
        },
      });
    } else {
      await this.prisma.supervisorBalance.update({
        where: { adminId },
        data: {
          collectedCash: {
            increment: amount,
          },
        },
      });
    }

    // 3. توثيق العملية في الاشتراكات أو في سجل الملاحظات
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const sub = await this.prisma.restaurantSubscription.create({
      data: {
        restaurantId,
        amount: amount,
        startsAt: new Date(),
        expiresAt: expiresAt,
        notes: notes || `دفعة نقدية محصلة يدوياً بواسطة المشرف: ${supervisor.name}`,
      },
    });

    return {
      message: 'تم تسجيل تحصيل المبلغ النقدي بنجاح وتراكمه بذمة المشرف',
      amount,
      subscription: sub,
    };
  }

  // ─── جلب تاريخ وأرشيف التسويات السابقة ───
  async getSettlementsHistory(adminId?: string) {
    const where: any = {};
    if (adminId) {
      where.adminId = adminId;
    }

    return this.prisma.governorateSettlement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        governorate: { select: { name: true } },
        admin: { select: { name: true, phone: true } },
        superAdmin: { select: { name: true } },
      },
    });
  }

  // ─── حاسبة داخلية لحجم العمليات في الدورة الحالية ───
  private async getCurrentCycleBreakdown(adminId: string, governorateId: string, lastSettledAt?: Date | null) {
    const timeFilter: any = {};
    if (lastSettledAt) {
      timeFilter.gte = lastSettledAt;
    }

    // 1. مبيعات كروت الشحن الفعلية فقط:
    // الكرت لا يُعد كاشاً/ربحاً للمشرف إلا بعد استخدامه من السائق، وأن يكون منشؤه وكيل شحن تابع للمحافظة.
    // الكروت المتاحة أو غير المستخدمة لا تدخل في التسوية.
    const cardTransactions = await this.prisma.walletTransaction.findMany({
      where: {
        type: 'recharge',
        rechargeCodeId: { not: null },
        rechargeCode: {
          isUsed: true,
          createdByEmployee: { governorateId },
        },
        createdAt: timeFilter,
      },
      select: { amount: true },
    });
    const cardSalesVolume = cardTransactions.reduce((acc, curr) => acc + Number(curr.amount), 0);

    // 2. مكافآت السائقين الممنوحة بواسطة هذا المشرف بالتحديد.
    // يبقى معلومة تشغيلية فقط ولا يدخل ضمن أرباح المنصة، لأن الأرباح المعتمدة هي:
    // كروت الشحن المستخدمة + رسوم التفعيل + الاشتراكات.
    const auditLogs = await this.prisma.auditLog.findMany({
      where: {
        actorId: adminId,
        actorType: 'admin',
        action: 'wallet.driver_rewarded',
        createdAt: timeFilter,
      },
      select: { metadata: true },
    });

    let manualRechargeVolume = 0;
    auditLogs.forEach((log) => {
      if (log.metadata && typeof log.metadata === 'object') {
        const amt = (log.metadata as any).amount;
        if (amt) manualRechargeVolume += Number(amt);
      }
    });

    // 3. تحصيل رسوم تفعيل واشتراكات المطاعم المفعلة في المحافظة
    const restaurantSubscriptions = await this.prisma.restaurantSubscription.findMany({
      where: {
        restaurant: { governorateId },
        createdAt: timeFilter,
      },
      select: { amount: true },
    });
    const restaurantFeesVolume = restaurantSubscriptions.reduce((acc, curr) => acc + Number(curr.amount), 0);

    return {
      cardSalesVolume,
      manualRechargeVolume,
      restaurantFeesVolume,
      totalVolume: cardSalesVolume + restaurantFeesVolume,
    };
  }

  private async getLatestCarriedDebt(adminId: string) {
    if (!adminId) return 0;

    const lastSettlement = await this.prisma.governorateSettlement.findFirst({
      where: { adminId },
      orderBy: { createdAt: 'desc' },
      select: { debtCarriedForward: true },
    });

    return Number(lastSettlement?.debtCarriedForward || 0);
  }
}
