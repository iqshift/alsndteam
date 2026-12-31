import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// ──── حدود المحافظات العراقية (Bounding Boxes) ────
// يُستخدم للكشف التلقائي عن المحافظة من الإحداثيات عند التسجيل
// يمكن توسيع هذه القائمة بحدود Polygon أكثر دقة مستقبلاً
const GOVERNORATE_BOUNDS = [
  { code: 'BG', name: 'بغداد',       minLat: 33.1, maxLat: 33.7,  minLng: 44.0, maxLng: 44.7 },
  { code: 'BS', name: 'البصرة',      minLat: 29.8, maxLat: 31.3,  minLng: 46.8, maxLng: 48.3 },
  { code: 'NJ', name: 'النجف',       minLat: 29.8, maxLat: 32.2,  minLng: 43.5, maxLng: 44.8 },
  { code: 'KR', name: 'كربلاء',      minLat: 32.2, maxLat: 32.9,  minLng: 43.6, maxLng: 44.5 },
  { code: 'BB', name: 'بابل',        minLat: 32.1, maxLat: 33.2,  minLng: 44.0, maxLng: 44.9 },
  { code: 'WS', name: 'واسط',        minLat: 31.8, maxLat: 33.1,  minLng: 45.3, maxLng: 46.5 },
  { code: 'DY', name: 'ديالى',       minLat: 33.0, maxLat: 34.8,  minLng: 44.4, maxLng: 46.3 },
  { code: 'AN', name: 'الأنبار',     minLat: 32.0, maxLat: 34.7,  minLng: 39.7, maxLng: 44.5 },
  { code: 'SL', name: 'صلاح الدين', minLat: 33.6, maxLat: 35.4,  minLng: 42.7, maxLng: 45.3 },
  { code: 'NK', name: 'نينوى',       minLat: 35.2, maxLat: 37.4,  minLng: 41.2, maxLng: 43.9 },
  { code: 'KK', name: 'كركوك',       minLat: 34.5, maxLat: 35.8,  minLng: 43.5, maxLng: 45.5 },
  { code: 'AR', name: 'أربيل',       minLat: 35.5, maxLat: 37.2,  minLng: 43.4, maxLng: 45.5 },
  { code: 'DH', name: 'دهوك',        minLat: 36.6, maxLat: 37.4,  minLng: 42.2, maxLng: 43.7 },
  { code: 'SL2', name: 'السليمانية', minLat: 34.9, maxLat: 36.6,  minLng: 44.7, maxLng: 46.5 },
  { code: 'MY', name: 'ميسان',       minLat: 31.3, maxLat: 33.0,  minLng: 46.3, maxLng: 47.6 },
  { code: 'DQ', name: 'ذي قار',      minLat: 30.3, maxLat: 32.3,  minLng: 45.3, maxLng: 47.1 },
  { code: 'MT', name: 'المثنى',      minLat: 29.3, maxLat: 31.8,  minLng: 43.5, maxLng: 46.2 },
  { code: 'QD', name: 'القادسية',    minLat: 31.5, maxLat: 32.7,  minLng: 44.2, maxLng: 45.5 },
];

@Injectable()
export class GovernoratesService {
  constructor(private prisma: PrismaService) {}

  // ──── كشف المحافظة تلقائياً من الإحداثيات ────
  // يُستدعى عند تسجيل مطعم أو سائق جديد دون الحاجة لأي إدخال من المستخدم
  detectGovernorateCodeFromCoords(lat: number, lng: number): string | null {
    for (const g of GOVERNORATE_BOUNDS) {
      if (lat >= g.minLat && lat <= g.maxLat && lng >= g.minLng && lng <= g.maxLng) {
        return g.code;
      }
    }
    return null;
  }

  // ──── جلب معرف المحافظة من قاعدة البيانات بالكود ────
  async getGovernorateIdByCoords(lat: number, lng: number): Promise<string | null> {
    const code = this.detectGovernorateCodeFromCoords(lat, lng);
    if (!code) return null;
    const gov = await this.prisma.governorate.findUnique({ where: { code } });
    return gov?.id ?? null;
  }

  // ──── CRUD: إنشاء محافظة جديدة ────
  async create(data: {
    name: string;
    code: string;
    lat: number;
    lng: number;
    supportPhone?: string | null;
    maxSearchDuration?: number;
    maxSearchRadius?: number;
    driverDecisionDuration?: number;
    driverDeduction?: number;
    restaurantCommission?: number;
  }) {
    const existing = await this.prisma.governorate.findFirst({
      where: { OR: [{ name: data.name }, { code: data.code }] },
    });
    if (existing) throw new ConflictException('المحافظة موجودة مسبقاً');

    return this.prisma.governorate.create({ data });
  }

  // ──── CRUD: جلب كافة المحافظات (للـ Super Admin) ────
  async findAll() {
    return this.prisma.governorate.findMany({
      include: {
        _count: {
          select: {
            restaurants: true,
            drivers:     true,
            admins:      true,
            orders:      true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  // ──── مسار عام لتطبيقات الهاتف لجلب المحافظات المدعومة ────
  async findPublicList() {
    return this.prisma.governorate.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        code: true,
        lat: true,
        lng: true,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  // ──── CRUD: جلب محافظة واحدة ────
  async findOne(id: string) {
    const gov = await this.prisma.governorate.findUnique({
      where: { id },
      include: {
        admins: {
          select: { id: true, name: true, phone: true, role: true, createdAt: true },
          where:  { role: 'staff' },
        },
        _count: {
          select: { restaurants: true, drivers: true, orders: true },
        },
      },
    });
    if (!gov) throw new NotFoundException('المحافظة غير موجودة');
    return gov;
  }

  // ──── CRUD: تحديث محافظة ────
  async update(
    id: string,
    data: {
      name?: string;
      code?: string;
      lat?: number;
      lng?: number;
      supportPhone?: string | null;
      maxSearchDuration?: number;
      maxSearchRadius?: number;
      driverDecisionDuration?: number;
      driverDeduction?: number;
      restaurantCommission?: number;
      isActive?: boolean;
    },
  ) {
    await this.findOne(id);
    return this.prisma.governorate.update({ where: { id }, data });
  }

  // ──── تصدير نسخة احتياطية بيانات محافظة بالكامل ────
  async exportGovernorateBackup(id: string) {
    const gov = await this.findOne(id);
    const [restaurants, drivers, admins, orders, zones, restaurantZones, employees] = await Promise.all([
      this.prisma.restaurant.findMany({ where: { governorateId: id } }),
      this.prisma.driver.findMany({ where: { governorateId: id } }),
      this.prisma.admin.findMany({ where: { governorateId: id } }),
      this.prisma.order.findMany({ where: { governorateId: id } }),
      this.prisma.zone.findMany({ where: { governorateId: id } }),
      this.prisma.restaurantZone.findMany({ where: { governorateId: id } }),
      this.prisma.employee.findMany({ where: { governorateId: id } }),
    ]);

    return {
      governorate: gov,
      exportedAt: new Date().toISOString(),
      data: {
        restaurants,
        drivers,
        admins,
        orders,
        zones,
        restaurantZones,
        employees,
      },
    };
  }

  // ──── CRUD: حذف محافظة بعد التحقق من كلمة مرور Super Admin ────
  async delete(id: string, superAdminId: string, passwordConfirm: string) {
    const superAdmin = await this.prisma.admin.findUnique({ where: { id: superAdminId } });
    if (!superAdmin || superAdmin.role !== 'admin' || superAdmin.governorateId !== null) {
      throw new ForbiddenException('صلاحية الحذف محصورة بـ Super Admin النظام الرئيسي فقط');
    }

    const bcrypt = require('bcryptjs');
    const isPasswordValid = await bcrypt.compare(passwordConfirm, superAdmin.passwordHash);
    if (!isPasswordValid) {
      throw new ForbiddenException('كلمة مرور السوبر أدمن غير صحيحة، تم إلغاء عملية الحذف للحماية!');
    }

    await this.findOne(id);

    // تحرير وحذف كاسكاد كامل ونظيف لجميع الموارد المترابطة بالمحافظة المحذوفة
    await this.prisma.$transaction([
      this.prisma.restaurantZoneUsage.deleteMany({
        where: {
          zone: {
            governorateId: id,
          },
        },
      }),
      this.prisma.restaurantZonePrice.deleteMany({
        where: {
          restaurantZone: {
            governorateId: id,
          },
        },
      }),
      this.prisma.restaurantZone.deleteMany({ where: { governorateId: id } }),
      this.prisma.admin.deleteMany({ where: { governorateId: id } }),
      this.prisma.employee.deleteMany({ where: { governorateId: id } }),
      this.prisma.restaurant.updateMany({ where: { governorateId: id }, data: { governorateId: null } }),
      this.prisma.driver.updateMany({ where: { governorateId: id }, data: { governorateId: null } }),
      this.prisma.order.updateMany({ where: { governorateId: id }, data: { governorateId: null } }),
      this.prisma.governorate.delete({ where: { id } }),
    ]);

    return { message: 'تم حذف المحافظة بنجاح وتأمين الموارد المترابطة.' };
  }

  // ──── إحصائيات لوحة التحكم: ملخص سريع لكل المحافظات ────
  async getDashboardStats(governorateId?: string | null) {
    const where = governorateId ? { governorateId } : {};

    const [totalOrders, totalRestaurants, totalDrivers, todayOrders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.restaurant.count({ where }),
      this.prisma.driver.count({ where }),
      this.prisma.order.count({
        where: {
          ...where,
          createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
    ]);

    return { totalOrders, totalRestaurants, totalDrivers, todayOrders };
  }

  // ──── نقل المدير (Admin) إلى محافظة معينة (Super Admin فقط) ────
  async assignAdminToGovernorate(adminId: string, governorateId: string | null) {
    // التحقق من وجود المحافظة
    if (governorateId) {
      const gov = await this.prisma.governorate.findUnique({ where: { id: governorateId } });
      if (!gov) throw new NotFoundException('المحافظة غير موجودة');
    }

    return this.prisma.admin.update({
      where:  { id: adminId },
      data:   { governorateId },
      select: { id: true, name: true, phone: true, role: true, governorateId: true },
    });
  }

  // ──── ربط الموارد الحالية بمحافظاتها (أداة هجرة للبيانات القديمة) ────
  async migrateExistingDataToGovernorates() {
    const results = { restaurants: 0, drivers: 0 };

    // هجرة المطاعم
    const restaurants = await this.prisma.restaurant.findMany({
      where: { governorateId: null },
      select: { id: true, lat: true, lng: true },
    });

    for (const r of restaurants) {
      const govId = await this.getGovernorateIdByCoords(Number(r.lat), Number(r.lng));
      if (govId) {
        await this.prisma.restaurant.update({ where: { id: r.id }, data: { governorateId: govId } });
        results.restaurants++;
      }
    }

    // هجرة السائقين
    const drivers = await this.prisma.driver.findMany({
      where: { governorateId: null, lat: { not: null }, lng: { not: null } },
      select: { id: true, lat: true, lng: true },
    });

    for (const d of drivers) {
      if (!d.lat || !d.lng) continue;
      const govId = await this.getGovernorateIdByCoords(Number(d.lat), Number(d.lng));
      if (govId) {
        await this.prisma.driver.update({ where: { id: d.id }, data: { governorateId: govId } });
        results.drivers++;
      }
    }

    return results;
  }

  // ──── نقل كافة بيانات المنصة بالكامل إلى محافظة بغداد ────
  async assignAllDataToBaghdad() {
    let baghdad = await this.prisma.governorate.findFirst({
      where: { OR: [{ code: 'BG' }, { name: { contains: 'بغداد' } }] },
    });
    if (!baghdad) {
      baghdad = await this.prisma.governorate.findFirst({ where: { isActive: true } });
    }
    if (!baghdad) return { message: 'لا توجد محافظة متاحة' };

    const bgId = baghdad.id;

    const [
      updatedDrivers,
      updatedRestaurants,
      updatedOrders,
      updatedEmployees,
      updatedZones,
      updatedRestaurantZones,
    ] = await Promise.all([
      this.prisma.driver.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
      this.prisma.restaurant.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
      this.prisma.order.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
      this.prisma.employee.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
      this.prisma.zone.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
      this.prisma.restaurantZone.updateMany({
        where: { OR: [{ governorateId: null }, { governorateId: { not: bgId } }] },
        data: { governorateId: bgId },
      }),
    ]);

    return {
      success: true,
      baghdadId: bgId,
      transferred: {
        drivers: updatedDrivers.count,
        restaurants: updatedRestaurants.count,
        orders: updatedOrders.count,
        employees: updatedEmployees.count,
        zones: updatedZones.count,
        restaurantZones: updatedRestaurantZones.count,
      },
    };
  }
}
