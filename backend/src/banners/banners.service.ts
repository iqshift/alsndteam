import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BannersService {
  constructor(private prisma: PrismaService) {}

  private readonly bannerInclude = {
    governorate: { select: { id: true, name: true } },
    governorates: {
      include: {
        governorate: { select: { id: true, name: true } },
      },
      orderBy: { governorate: { name: 'asc' as const } },
    },
  };

  private normalizeGovernorateIds(ids?: string[] | string | null) {
    if (!ids) return [];
    const rawIds = Array.isArray(ids) ? ids : [ids];
    return Array.from(new Set(rawIds.map((id) => id?.toString().trim()).filter(Boolean)));
  }

  private getRequestedGovernorateIds(data: {
    governorateId?: string | null;
    governorateIds?: string[] | string | null;
  }) {
    if (data.governorateIds !== undefined) {
      return this.normalizeGovernorateIds(data.governorateIds);
    }
    return data.governorateId ? this.normalizeGovernorateIds(data.governorateId) : [];
  }

  private getBannerTargetWhere(govId: string | null) {
    const globalBanner = {
      governorateId: null,
      governorates: { none: {} },
    };

    if (!govId) {
      return globalBanner;
    }

    return {
      OR: [
        globalBanner,
        { governorateId: govId },
        { governorates: { some: { governorateId: govId } } },
      ],
    };
  }

  // ─── Restaurant: Get Active Banners for Restaurant's Governorate ───
  async getBannersForRestaurant(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { governorateId: true },
    });

    const govId = restaurant?.governorateId ?? null;

    const banners = await this.prisma.banner.findMany({
      where: {
        isActive: true,
        ...this.getBannerTargetWhere(govId),
      },
      orderBy: [
        { orderIndex: 'asc' },
        { createdAt: 'desc' },
      ],
      include: this.bannerInclude,
    });

    // Read auto scroll interval from AdminSettings
    let autoScrollInterval = 4;
    try {
      const adminSettings = await this.prisma.adminSettings.findUnique({
        where: { id: 'default' },
      });
      if (adminSettings?.settings && typeof adminSettings.settings === 'object') {
        const settingsObj = adminSettings.settings as any;
        if (settingsObj.bannerAutoScrollInterval) {
          autoScrollInterval = Number(settingsObj.bannerAutoScrollInterval);
        }
      }
    } catch (_) {}

    return {
      banners,
      autoScrollInterval,
    };
  }

  // ─── Admin: Get All Banners (Filtered by Admin Governorate) ───
  async getBannersForAdmin(adminUser: any) {
    const govId = adminUser.governorateId ?? null;

    const where: any = {};
    if (govId) {
      where.OR = [
        { governorateId: null, governorates: { none: {} } },
        { governorateId: govId },
        { governorates: { some: { governorateId: govId } } },
      ];
    }

    const banners = await this.prisma.banner.findMany({
      where,
      orderBy: [
        { orderIndex: 'asc' },
        { createdAt: 'desc' },
      ],
      include: this.bannerInclude,
    });

    let autoScrollInterval = 4;
    try {
      const adminSettings = await this.prisma.adminSettings.findUnique({
        where: { id: 'default' },
      });
      if (adminSettings?.settings && typeof adminSettings.settings === 'object') {
        const settingsObj = adminSettings.settings as any;
        if (settingsObj.bannerAutoScrollInterval) {
          autoScrollInterval = Number(settingsObj.bannerAutoScrollInterval);
        }
      }
    } catch (_) {}

    return {
      banners,
      autoScrollInterval,
    };
  }

  // ─── Admin: Create Banner ───
  async createBanner(adminUser: any, data: {
    title?: string;
    imageUrl: string;
    linkUrl?: string;
    governorateId?: string | null;
    governorateIds?: string[] | null;
    isActive?: boolean;
    orderIndex?: number;
  }) {
    let targetGovIds = this.getRequestedGovernorateIds(data);

    // Governorate admin can only create for their own governorate
    if (adminUser.governorateId) {
      targetGovIds = [adminUser.governorateId];
    }

    return this.prisma.banner.create({
      data: {
        title: data.title || null,
        imageUrl: data.imageUrl,
        linkUrl: data.linkUrl || null,
        governorateId: targetGovIds.length === 1 ? targetGovIds[0] : null,
        governorates: targetGovIds.length
          ? {
              create: targetGovIds.map((governorateId) => ({
                governorate: { connect: { id: governorateId } },
              })),
            }
          : undefined,
        isActive: data.isActive !== undefined ? data.isActive : true,
        orderIndex: data.orderIndex !== undefined ? Number(data.orderIndex) : 0,
      },
      include: this.bannerInclude,
    });
  }

  // ─── Admin: Update Banner ───
  async updateBanner(adminUser: any, id: string, data: {
    title?: string;
    imageUrl?: string;
    linkUrl?: string;
    governorateId?: string | null;
    governorateIds?: string[] | null;
    isActive?: boolean;
    orderIndex?: number;
  }) {
    const existing = await this.prisma.banner.findUnique({
      where: { id },
      include: { governorates: true },
    });
    if (!existing) throw new NotFoundException('البانر غير موجود');

    const existingGovernorateIds = [
      ...(existing.governorateId ? [existing.governorateId] : []),
      ...existing.governorates.map((item) => item.governorateId),
    ];
    if (adminUser.governorateId && (existingGovernorateIds.length === 0 || existingGovernorateIds.some(govId => govId !== adminUser.governorateId))) {
      throw new ForbiddenException('ليس لديك صلاحية لتعديل هذا البانر');
    }

    let targetGovIds: string[] | undefined;
    if (data.governorateIds !== undefined || data.governorateId !== undefined) {
      targetGovIds = this.getRequestedGovernorateIds(data);
      if (adminUser.governorateId) {
        targetGovIds = [adminUser.governorateId];
      }
    }

    return this.prisma.banner.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl }),
        ...(data.linkUrl !== undefined && { linkUrl: data.linkUrl }),
        ...(targetGovIds !== undefined && {
          governorateId: targetGovIds.length === 1 ? targetGovIds[0] : null,
          governorates: {
            deleteMany: {},
            create: targetGovIds.map((governorateId) => ({
              governorate: { connect: { id: governorateId } },
            })),
          },
        }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.orderIndex !== undefined && { orderIndex: Number(data.orderIndex) }),
      },
      include: this.bannerInclude,
    });
  }

  // ─── Admin: Delete Banner ───
  async deleteBanner(adminUser: any, id: string) {
    const existing = await this.prisma.banner.findUnique({
      where: { id },
      include: { governorates: true },
    });
    if (!existing) throw new NotFoundException('البانر غير موجود');

    const existingGovernorateIds = [
      ...(existing.governorateId ? [existing.governorateId] : []),
      ...existing.governorates.map((item) => item.governorateId),
    ];
    if (adminUser.governorateId && (existingGovernorateIds.length === 0 || existingGovernorateIds.some(govId => govId !== adminUser.governorateId))) {
      throw new ForbiddenException('ليس لديك صلاحية لحذف هذا البانر');
    }

    await this.prisma.banner.delete({ where: { id } });
    return { success: true, message: 'تم حذف البانر بنجاح' };
  }

  // ─── Admin: Update Auto Scroll Interval ───
  async updateAutoScrollInterval(adminUser: any, intervalSeconds: number) {
    const validInterval = Math.max(2, Math.min(30, Number(intervalSeconds) || 4));

    let settingsObj: any = {};
    const existingSettings = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });

    if (existingSettings?.settings && typeof existingSettings.settings === 'object') {
      settingsObj = { ...(existingSettings.settings as object) };
    }

    settingsObj.bannerAutoScrollInterval = validInterval;

    await this.prisma.adminSettings.upsert({
      where: { id: 'default' },
      update: { settings: settingsObj },
      create: { id: 'default', settings: settingsObj },
    });

    return { success: true, bannerAutoScrollInterval: validInterval };
  }
}
