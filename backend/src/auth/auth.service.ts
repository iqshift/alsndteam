import { Injectable, UnauthorizedException, ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { OtpService } from './otp.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private otp: OtpService,
  ) {}

  // ─── Restaurant Registration ───
  async registerRestaurant(data: {
    name: string;
    phone: string;
    password: string;
    lat: number;
    lng: number;
    businessType: string;
    imageUrl?: string;
    restaurantZoneId?: string;
    governorateId?: string;
  }) {
    const existing = await this.prisma.restaurant.findUnique({
      where: { phone: data.phone },
    });
    if (existing) throw new ConflictException('Phone already registered');

    const passwordHash = await bcrypt.hash(data.password, 12);

    let governorateId: string | null = null;
    let governorateName: string | null = null;

    // 1. استخدام المحافظة المحددة صراحة من قبل التطبيق أولاً
    if (data.governorateId) {
      const explicitGov = await this.prisma.governorate.findUnique({
        where: { id: data.governorateId },
      });
      if (explicitGov) {
        governorateId = explicitGov.id;
        governorateName = explicitGov.name;
      }
    }

    // 2. كشف المحافظة تلقائياً من الإحداثيات كـ Fallback
    if (!governorateId && data.lat && data.lng) {
      const governoratesService = (this as any).governoratesService;
      if (governoratesService) {
        governorateId = await governoratesService.getGovernorateIdByCoords(data.lat, data.lng);
      }
    }

    // البحث السريع عن المحافظة المربوطة
    if (!governorateId && data.lat && data.lng) {
      // فحص كود المحافظة المباشر من الإحداثيات
      const bounds = [
        { code: 'BG', name: 'بغداد', minLat: 33.1, maxLat: 33.7, minLng: 44.0, maxLng: 44.7 },
        { code: 'BS', name: 'البصرة', minLat: 29.8, maxLat: 31.3, minLng: 46.8, maxLng: 48.3 },
        { code: 'NJ', name: 'النجف', minLat: 29.8, maxLat: 32.2, minLng: 43.5, maxLng: 44.8 },
        { code: 'KR', name: 'كربلاء', minLat: 32.2, maxLat: 32.9, minLng: 43.6, maxLng: 44.5 },
        { code: 'BB', name: 'بابل', minLat: 32.1, maxLat: 33.2, minLng: 44.0, maxLng: 44.9 },
        { code: 'WS', name: 'واسط', minLat: 31.8, maxLat: 33.1, minLng: 45.3, maxLng: 46.5 },
        { code: 'DY', name: 'ديالى', minLat: 33.0, maxLat: 34.8, minLng: 44.4, maxLng: 46.3 },
        { code: 'AN', name: 'الأنبار', minLat: 32.0, maxLat: 34.7, minLng: 39.7, maxLng: 44.5 },
        { code: 'SL', name: 'صلاح الدين', minLat: 33.6, maxLat: 35.4, minLng: 42.7, maxLng: 45.3 },
        { code: 'NK', name: 'نينوى', minLat: 35.2, maxLat: 37.4, minLng: 41.2, maxLng: 43.9 },
        { code: 'KK', name: 'كركوك', minLat: 34.5, maxLat: 35.8, minLng: 43.5, maxLng: 45.5 },
        { code: 'AR', name: 'أربيل', minLat: 35.5, maxLat: 37.2, minLng: 43.4, maxLng: 45.5 },
        { code: 'DH', name: 'دهوك', minLat: 36.6, maxLat: 37.4, minLng: 42.2, maxLng: 43.7 },
        { code: 'SL2', name: 'السليمانية', minLat: 34.9, maxLat: 36.6, minLng: 44.7, maxLng: 46.5 },
        { code: 'MY', name: 'ميسان', minLat: 31.3, maxLat: 33.0, minLng: 46.3, maxLng: 47.6 },
        { code: 'DQ', name: 'ذي قار', minLat: 30.3, maxLat: 32.3, minLng: 45.3, maxLng: 47.1 },
        { code: 'MT', name: 'المثنى', minLat: 29.3, maxLat: 31.8, minLng: 43.5, maxLng: 46.2 },
        { code: 'QD', name: 'القادسية', minLat: 31.5, maxLat: 32.7, minLng: 44.2, maxLng: 45.5 },
      ];
      const match = bounds.find(b => data.lat >= b.minLat && data.lat <= b.maxLat && data.lng >= b.minLng && data.lng <= b.maxLng);
      if (match) {
        governorateName = match.name;
        const govInDb = await this.prisma.governorate.findUnique({ where: { code: match.code } });
        if (govInDb) governorateId = govInDb.id;
      }
    }

    // 3. Fallback: إذا تعذر تحديد المحافظة، يتم ربطه تلقائياً بالمحافظة الرئيسية الفعالة (بغداد)
    if (!governorateId) {
      const defaultGov = await this.prisma.governorate.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (defaultGov) {
        governorateId = defaultGov.id;
        governorateName = defaultGov.name;
      }
    }

    const restaurant = await this.prisma.restaurant.create({
      data: {
        name: data.name,
        phone: data.phone,
        passwordHash,
        lat: data.lat,
        lng: data.lng,
        businessType: data.businessType,
        imageUrl: data.imageUrl || null,
        restaurantZoneId: data.restaurantZoneId || null,
        governorateId: governorateId || null,
        status: 'pending',
      },
    });

    const adminSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const settings = (adminSettings?.settings as any) || {};

    return {
      message: 'Registration request submitted successfully',
      id: restaurant.id,
      isGovernorateSupported: !!governorateId,
      governorateName: governorateName,
      unsupportedGovPartnerTitle: settings.unsupportedGovPartnerTitle || 'منطقتك غير مدعومة حالياً 📍',
      unsupportedGovPartnerSub: settings.unsupportedGovPartnerSub || 'أهلاً بك في تيم السند! تم تسجيل طلب متجرك بنجاح. خدمة التوصيل غير متوفرة في محافظتك حالياً وسوف تتوفر قريباً جداً. سيتم تفعيل حسابك والتواصل معك فور انطلاق الخدمة!',
    };
  }

  // ─── Driver Registration ───
  async registerDriver(data: {
    name: string;
    phone: string;
    password: string;
    governorateId?: string;
    vehicleType?: string;
  }) {
    const existing = await this.prisma.driver.findUnique({
      where: { phone: data.phone },
    });
    if (existing) throw new ConflictException('Phone already registered');

    const passwordHash = await bcrypt.hash(data.password, 10);

    let selectedGovId = data.governorateId;
    if (selectedGovId) {
      const gov = await this.prisma.governorate.findUnique({
        where: { id: selectedGovId },
      });
      if (!gov || !gov.isActive) {
        selectedGovId = undefined;
      }
    }

    if (!selectedGovId) {
      const defaultGov = await this.prisma.governorate.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      selectedGovId = defaultGov ? defaultGov.id : undefined;
    }

    // قراءة إعداد مكافأة تسجيل السائق التلقائية
    let bonusAmount = 0;
    let bonusMessage = 'أهلاً بك في زون دليفري! هذه مكافأة التسجيل الترحيبية في محفظتك';
    let bonusDenomination: number | undefined;
    try {
      const adminSettings = await this.prisma.adminSettings.findUnique({
        where: { id: 'default' },
      });
      const cfg = (adminSettings?.settings as any) || {};
      const enabled = cfg.driverRegistrationBonusEnabled === true;
      const amt = Number(cfg.driverRegistrationBonusAmount || 0);
      if (enabled && Number.isFinite(amt) && amt > 0) {
        bonusAmount = amt;
        if (typeof cfg.driverRegistrationBonusMessage === 'string' && cfg.driverRegistrationBonusMessage.trim()) {
          bonusMessage = cfg.driverRegistrationBonusMessage.trim();
        }
        const denom = Number(cfg.driverRegistrationBonusDenomination || amt);
        if ([250, 500, 1000, 5000, 10000, 25000, 50000].includes(denom)) {
          bonusDenomination = denom;
        }
      }
    } catch {
      // ignore settings read errors during registration
    }

    const driver = await this.prisma.$transaction(async (tx) => {
      const created = await tx.driver.create({
        data: {
          name: data.name,
          phone: data.phone,
          passwordHash,
          vehicleType: data.vehicleType === 'car' ? 'car' : 'bike',
          governorateId: selectedGovId ?? null,
          walletBalance: bonusAmount > 0 ? bonusAmount : 0,
        },
      });

      if (bonusAmount > 0) {
        await tx.walletTransaction.create({
          data: {
            driverId: created.id,
            type: 'recharge',
            amount: bonusAmount,
            balanceAfter: bonusAmount,
          },
        });
      }

      return created;
    });

    const tokens = await this.generateTokens(driver.id, 'driver');
    return {
      ...tokens,
      ...(bonusAmount > 0
        ? {
            registrationBonus: {
              amount: bonusAmount,
              message: bonusMessage,
              denomination: bonusDenomination ?? bonusAmount,
            },
          }
        : {}),
    };
  }

  // ─── Admin Registration (admin only) ───
  async registerAdmin(data: {
    name: string;
    phone: string;
    password: string;
  }) {
    const existing = await this.prisma.admin.findUnique({
      where: { phone: data.phone },
    });
    if (existing) throw new ConflictException('Phone already registered');

    const passwordHash = await bcrypt.hash(data.password, 10);

    const admin = await this.prisma.admin.create({
      data: {
        name: data.name,
        phone: data.phone,
        passwordHash,
      },
    });

    return this.generateTokens(admin.id, 'admin');
  }

  // ─── Login (all user types) ───
  async login(phone: string, password: string, userType: 'restaurant' | 'driver' | 'admin' | 'employee') {
    let user: any;

    if (userType === 'restaurant') {
      user = await this.prisma.restaurant.findUnique({ where: { phone } });
    } else if (userType === 'driver') {
      user = await this.prisma.driver.findUnique({ where: { phone } });
    } else if (userType === 'employee') {
      user = await this.prisma.employee.findUnique({ where: { phone } });
    } else {
      user = await this.prisma.admin.findUnique({ where: { phone } });
    }

    if (!user) throw new UnauthorizedException('Invalid credentials');
    if (user.status && user.status !== 'active') {
      if (userType === 'restaurant' && user.status === 'pending') {
        // Allow pending restaurant to login, UI will handle displaying pending notice
      } else if (userType === 'restaurant' && user.status === 'rejected') {
        const reasonStr = user.rejectionReason ? ` السبب: ${user.rejectionReason}` : '';
        throw new UnauthorizedException(`تم رفض طلب تسجيل حسابك من قبل الإدارة.${reasonStr}`);
      } else {
        if (user.status === 'pending') {
          throw new UnauthorizedException('بانتظار موافقة الإدارة على الحساب');
        }
        throw new UnauthorizedException('الحساب معطل أو غير نشط');
      }
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) throw new UnauthorizedException('Invalid credentials');

    return this.generateTokens(user.id, userType);
  }

  // ─── Refresh Token ───
  async refreshToken(refreshToken: string) {
    try {
      const payload = this.jwt.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET', this.config.get('JWT_SECRET')),
      });

      const stored = await this.prisma.refreshToken.findUnique({
        where: { token: refreshToken },
      });

      if (!stored || stored.expiresAt < new Date()) {
        throw new Error('Invalid refresh token');
      }

      await this.prisma.refreshToken.delete({ where: { token: refreshToken } });

      return this.generateTokens(payload.sub, payload.userType);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  // ─── OTP Flow ───
  async sendOtp(phone: string) {
    await this.otp.generateOtp(phone);
    return { message: 'OTP sent successfully' };
  }

  async verifyOtpLogin(phone: string, code: string, userType: 'restaurant' | 'driver') {
    const valid = await this.otp.verifyOtp(phone, code);
    if (!valid) throw new BadRequestException('Invalid or expired OTP');

    let user: any;
    if (userType === 'restaurant') {
      user = await this.prisma.restaurant.findUnique({ where: { phone } });
    } else {
      user = await this.prisma.driver.findUnique({ where: { phone } });
    }

    if (!user) throw new UnauthorizedException('Phone not registered');

    return this.generateTokens(user.id, userType);
  }

  private async generateTokens(userId: string, userType: string) {
    const payload = { 
      sub: userId, 
      userType,
      nonce: Math.random().toString(36).substring(7) + Date.now()
    };

    const accessToken = this.jwt.sign(payload, {
      expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
    });

    const refreshToken = this.jwt.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET', this.config.get('JWT_SECRET')),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
    });

    await this.prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId,
        userType,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  async updateAdminProfile(adminId: string, data: { name?: string; phone?: string; password?: string }) {
    if (data.phone) {
      const existing = await this.prisma.admin.findFirst({
        where: {
          phone: data.phone,
          NOT: { id: adminId }
        }
      });
      if (existing) throw new ConflictException('رقم الهاتف مسجل بالفعل لدى مشرف آخر');
    }

    const updateData: any = {};
    if (data.name) updateData.name = data.name;
    if (data.phone) updateData.phone = data.phone;
    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, 10);
    }

    const updated = await this.prisma.admin.update({
      where: { id: adminId },
      data: updateData,
    });

    return {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      role: updated.role,
    };
  }

  async getAllStaff() {
    return this.prisma.admin.findMany({
      where: { role: 'staff' },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        permissions: true,
        governorateId: true,
        governorate: { select: { id: true, name: true, code: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createStaff(data: { name: string; phone: string; password: string; permissions?: any; governorateId?: string | null }) {
    const existing = await this.prisma.admin.findUnique({
      where: { phone: data.phone },
    });
    if (existing) throw new ConflictException('رقم الهاتف مسجل مسبقاً لمشرف أو مساعد آخر');

    const passwordHash = await bcrypt.hash(data.password, 10);

    return this.prisma.admin.create({
      data: {
        name: data.name,
        phone: data.phone,
        passwordHash,
        role: 'staff',
        permissions: data.permissions || {},
        governorateId: data.governorateId || null,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        permissions: true,
        governorateId: true,
        governorate: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async updateStaff(id: string, data: { name?: string; phone?: string; password?: string; permissions?: any; governorateId?: string | null }) {
    const staff = await this.prisma.admin.findUnique({ where: { id } });
    if (!staff || staff.role !== 'staff') {
      throw new NotFoundException('حساب المساعد غير موجود');
    }

    if (data.phone) {
      const existing = await this.prisma.admin.findFirst({
        where: {
          phone: data.phone,
          NOT: { id },
        },
      });
      if (existing) throw new ConflictException('رقم الهاتف مسجل لمستخدم آخر');
    }

    const updateData: any = {};
    if (data.name) updateData.name = data.name;
    if (data.phone) updateData.phone = data.phone;
    if (data.permissions) updateData.permissions = data.permissions;
    if (data.governorateId !== undefined) updateData.governorateId = data.governorateId;
    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, 10);
    }

    return this.prisma.admin.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        permissions: true,
        governorateId: true,
        governorate: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async deleteStaff(id: string) {
    const staff = await this.prisma.admin.findUnique({ where: { id } });
    if (!staff || staff.role !== 'staff') {
      throw new NotFoundException('حساب المساعد غير موجود');
    }

    await this.prisma.admin.delete({ where: { id } });
    return { message: 'تم حذف المساعد بنجاح' };
  }
}
