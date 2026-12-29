import { AdminScope } from '../common/decorators/admin-scope.decorator';
import { Controller, Get, Post, Put, Delete, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ZonesService } from './zones.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UuidParam } from '../common/decorators/uuid.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { Public } from '../common/decorators/public.decorator';

@Controller('zones')
@UseGuards(RolesGuard)
export class ZonesController {
  constructor(private zonesService: ZonesService) {}

  private getEffectiveGovId(req: any, queryGovId?: string): string | null {
    // 1. إذا كان المستخدم مدير محافظة وليس Super Admin، يُفرض عليه governorateId الخاص به دائماً لمنع أي تداخل بيانات
    if (req.user?.governorateId && !req.user?.isSuperAdmin) {
      return req.user.governorateId;
    }

    const overrideGov = req.headers['x-override-governorate-id'];
    const effective = (queryGovId && queryGovId !== 'all') 
      ? queryGovId 
      : (overrideGov && overrideGov !== 'all') 
        ? overrideGov 
        : req.user?.governorateId;

    return (effective === 'all' || !effective) ? null : effective;
  }

  @Post()
  @AdminScope({ model: 'zone', source: 'body', key: 'parentId', optional: true })
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'create' })
  create(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      deliveryPrice: number;
      driverDeduction: number;
      boundaryGeoJson: any;
      isGroup?: boolean;
      parentId?: string | null;
      governorateId?: string | null;
    },
  ) {
    const govId = this.getEffectiveGovId(req, body.governorateId || undefined);
    return this.zonesService.create({ ...body, governorateId: govId });
  }

  @Get()
  findAll(@Req() req: any, @Query('governorateId') queryGovId?: string) {
    const govId = this.getEffectiveGovId(req, queryGovId);
    return this.zonesService.findAll(govId);
  }

  @Get('active')
  findActive() {
    return this.zonesService.findActive();
  }

  @Get('point')
  getZoneForPoint(@Query('lat') lat: number, @Query('lng') lng: number) {
    return this.zonesService.getZoneForPoint(lat, lng);
  }

  @Get(':id')
  findOne(@UuidParam('id') id: string) {
    return this.zonesService.findOne(id);
  }

  @Put(':id')
  @AdminScope({ model: 'zone', source: 'params', key: 'id' }, { model: 'zone', source: 'body', key: 'parentId', optional: true })
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'update' })
  update(
    @UuidParam('id') id: string,
    @Body()
    body: {
      name?: string;
      deliveryPrice?: number;
      driverDeduction?: number;
      isActive?: boolean;
      boundaryGeoJson?: any;
      isGroup?: boolean;
      parentId?: string | null;
    },
  ) {
    return this.zonesService.update(id, body);
  }

  @Delete(':id')
  @AdminScope({ model: 'zone', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'delete' })
  delete(@UuidParam('id') id: string) {
    return this.zonesService.delete(id);
  }

  // ─── Restaurant Zones (مناطق المطاعم - مجرد اسم فقط) ───
  @Public()
  @Get('restaurant-zones/all')
  async findAllRestaurantZones(
    @Req() req: any,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('governorateId') queryGovId?: string,
  ) {
    let govId = this.getEffectiveGovId(req, queryGovId);

    if (lat && lng) {
      const resolvedFromCoords = await this.zonesService.resolveGovernorateIdFromCoords(
        parseFloat(lat),
        parseFloat(lng),
      );
      if (resolvedFromCoords) {
        govId = resolvedFromCoords;
      }
    }

    return this.zonesService.findAllRestaurantZones(govId);
  }

  @Post('restaurant-zones')
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'create' })
  createRestaurantZone(@Req() req: any, @Body() body: { name: string; governorateId?: string | null }) {
    const govId = this.getEffectiveGovId(req, body.governorateId || undefined);
    return this.zonesService.createRestaurantZone(body.name, govId);
  }

  @Put('restaurant-zones/:id')
  @AdminScope({ model: 'restaurantZone', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'update' })
  updateRestaurantZone(@UuidParam('id') id: string, @Body() body: { name: string }) {
    return this.zonesService.updateRestaurantZone(id, body.name);
  }

  @Delete('restaurant-zones/:id')
  @AdminScope({ model: 'restaurantZone', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'zones', action: 'delete' })
  deleteRestaurantZone(@UuidParam('id') id: string) {
    return this.zonesService.deleteRestaurantZone(id);
  }
}
