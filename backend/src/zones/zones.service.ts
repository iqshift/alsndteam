import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ZonesService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    name: string;
    deliveryPrice: number;
    driverDeduction: number;
    boundaryGeoJson: any;
    isGroup?: boolean;
    parentId?: string | null;
    governorateId?: string | null;
  }) {
    // Store GeoJSON directly as JSON
    const deliveryPrice = data.isGroup ? 0 : data.deliveryPrice;
    const driverDeduction = data.isGroup ? 0 : data.driverDeduction;

    return this.prisma.zone.create({
      data: {
        name: data.name,
        deliveryPrice,
        driverDeduction,
        boundary: data.boundaryGeoJson || undefined,
        isGroup: data.isGroup ?? false,
        parentId: data.parentId || null,
        governorateId: data.governorateId || null,
      },
    });
  }

  async resolveGovernorateId(input?: string | null): Promise<string | null> {
    if (!input || input === 'all') return null;
    if (input.length <= 5) {
      const gov = await this.prisma.governorate.findFirst({ where: { code: input } });
      return gov ? gov.id : input;
    }
    return input;
  }

  async findAll(governorateId?: string | null) {
    const resolvedGovId = await this.resolveGovernorateId(governorateId);
    const where: any = {};
    if (resolvedGovId) {
      where.governorateId = resolvedGovId;
    }

    return this.prisma.zone.findMany({
      where,
      include: {
        parent: {
          select: { id: true, name: true }
        }
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findActive() {
    return this.prisma.zone.findMany({
      where: { isActive: true },
      include: {
        parent: {
          select: { id: true, name: true }
        }
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const zone = await this.prisma.zone.findUnique({
      where: { id },
      include: {
        parent: {
          select: { id: true, name: true }
        }
      }
    });
    if (!zone) throw new NotFoundException('Zone not found');
    return zone;
  }

  async update(
    id: string,
    data: {
      name?: string;
      deliveryPrice?: number;
      driverDeduction?: number;
      isActive?: boolean;
      boundaryGeoJson?: any;
      isGroup?: boolean;
      parentId?: string | null;
    },
  ) {
    await this.findOne(id);

    const updateData: any = {};
    if (data.name) updateData.name = data.name;
    if (data.deliveryPrice !== undefined) updateData.deliveryPrice = data.deliveryPrice;
    if (data.driverDeduction !== undefined) updateData.driverDeduction = data.driverDeduction;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;
    if (data.isGroup !== undefined) updateData.isGroup = data.isGroup;
    if (data.parentId !== undefined) updateData.parentId = data.parentId || null;
    if (data.boundaryGeoJson) {
      updateData.boundary = data.boundaryGeoJson;
    }

    if (updateData.isGroup) {
      updateData.deliveryPrice = 0;
      updateData.driverDeduction = 0;
    }

    return this.prisma.zone.update({ where: { id }, data: updateData });
  }

  async delete(id: string) {
    await this.findOne(id);
    return this.prisma.zone.delete({ where: { id } });
  }

  // Get zone for a specific point (point-in-polygon check)
  async getZoneForPoint(lat: number, lng: number) {
    const zones = await this.prisma.zone.findMany({
      where: { isActive: true },
    });

    for (const zone of zones) {
      const boundary = zone.boundary as any;
      if (boundary && this.isPointInPolygon(lng, lat, boundary)) {
        return {
          id: zone.id,
          name: zone.name,
          deliveryPrice: zone.deliveryPrice,
          driverDeduction: zone.driverDeduction,
        };
      }
    }
    return null;
  }

  // Simple point-in-polygon check (ray casting algorithm)
  private isPointInPolygon(
    pointLng: number,
    pointLat: number,
    geoJson: any,
  ): boolean {
    if (!geoJson || !geoJson.coordinates) return false;

    const coordinates = geoJson.coordinates[0]; // First ring of polygon
    let inside = false;

    for (let i = 0, j = coordinates.length - 1; i < coordinates.length; j = i++) {
      const xi = coordinates[i][0];
      const yi = coordinates[i][1];
      const xj = coordinates[j][0];
      const yj = coordinates[j][1];

      const intersect =
        yi > pointLat !== yj > pointLat &&
        pointLng < ((xj - xi) * (pointLat - yi)) / (yj - yi) + xi;

      if (intersect) inside = !inside;
    }

    return inside;
  }

  // ─── Restaurant Zones (مناطق المطاعم - مجرد اسم فقط) ───
  async findAllRestaurantZones(governorateId?: string | null) {
    const resolvedGovId = await this.resolveGovernorateId(governorateId);
    const where: any = {};
    if (resolvedGovId) {
      where.governorateId = resolvedGovId;
    }

    return this.prisma.restaurantZone.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { restaurants: true },
        },
      },
    });
  }

  async createRestaurantZone(name: string, governorateId?: string | null) {
    if (!name || !name.trim()) throw new BadRequestException('اسم منطقة المطعم مطلوب');
    return this.prisma.restaurantZone.create({
      data: { name: name.trim(), governorateId: governorateId || null },
    });
  }

  async updateRestaurantZone(id: string, name: string) {
    if (!name || !name.trim()) throw new BadRequestException('اسم منطقة المطعم مطلوب');
    return this.prisma.restaurantZone.update({
      where: { id },
      data: { name: name.trim() },
    });
  }

  async deleteRestaurantZone(id: string) {
    return this.prisma.restaurantZone.delete({
      where: { id },
    });
  }

  // ─── Helper: تحديد UUID المحافظة من الإحداثيات ───
  async resolveGovernorateIdFromCoords(lat: number, lng: number): Promise<string | null> {
    const bounds = [
      { code: 'BG',  minLat: 33.0, maxLat: 33.7, minLng: 44.0, maxLng: 44.7 }, // بغداد
      { code: 'BS',  minLat: 29.8, maxLat: 31.3, minLng: 46.8, maxLng: 48.3 }, // البصرة
      { code: 'NJ',  minLat: 29.8, maxLat: 32.2, minLng: 43.5, maxLng: 44.8 }, // النجف
      { code: 'KR',  minLat: 32.2, maxLat: 32.9, minLng: 43.6, maxLng: 44.5 }, // كربلاء
      { code: 'BB',  minLat: 32.1, maxLat: 33.2, minLng: 44.0, maxLng: 44.9 }, // بابل
      { code: 'WS',  minLat: 31.8, maxLat: 33.1, minLng: 45.3, maxLng: 46.5 }, // واسط
      { code: 'DY',  minLat: 33.0, maxLat: 34.8, minLng: 44.4, maxLng: 46.3 }, // ديالى
      { code: 'AN',  minLat: 32.0, maxLat: 34.7, minLng: 39.7, maxLng: 44.5 }, // الأنبار
      { code: 'SL',  minLat: 33.6, maxLat: 35.4, minLng: 42.7, maxLng: 45.3 }, // صلاح الدين
      { code: 'NK',  minLat: 35.2, maxLat: 37.4, minLng: 41.2, maxLng: 43.9 }, // نينوى
      { code: 'KK',  minLat: 34.5, maxLat: 35.8, minLng: 43.5, maxLng: 45.5 }, // كركوك
      { code: 'AR',  minLat: 35.5, maxLat: 37.2, minLng: 43.4, maxLng: 45.5 }, // أربيل
      { code: 'DH',  minLat: 36.6, maxLat: 37.4, minLng: 42.2, maxLng: 43.7 }, // دهوك
      { code: 'SL2', minLat: 34.9, maxLat: 36.6, minLng: 44.7, maxLng: 46.5 }, // السليمانية
      { code: 'MY',  minLat: 31.3, maxLat: 33.0, minLng: 46.3, maxLng: 47.6 }, // ميسان
      { code: 'DQ',  minLat: 30.3, maxLat: 32.3, minLng: 45.3, maxLng: 47.1 }, // ذي قار
      { code: 'MT',  minLat: 29.3, maxLat: 31.8, minLng: 43.5, maxLng: 46.2 }, // المثنى
      { code: 'QD',  minLat: 31.5, maxLat: 32.7, minLng: 44.2, maxLng: 45.5 }, // القادسية
    ];

    const matched = bounds.find(
      (b) => lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng,
    );

    if (matched) {
      const gov = await this.prisma.governorate.findFirst({ where: { code: matched.code } });
      if (gov) return gov.id;
    }

    return null;
  }
}

