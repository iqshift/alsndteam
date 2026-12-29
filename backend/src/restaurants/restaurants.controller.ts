import { AdminScope } from '../common/decorators/admin-scope.decorator';

import { Controller, Get, Post, Patch, Put, Delete, Body, Param, Query, UseGuards, UseInterceptors, UploadedFile, Req, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import { RestaurantsService } from './restaurants.service';
import { SettingsService } from '../settings/settings.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UuidParam } from '../common/decorators/uuid.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { Request } from 'express';
import { CreateRestaurantDto, UpdateRestaurantDto } from './dto/restaurants.dto';
import { Permissions } from '../common/decorators/permissions.decorator';

import { EventsGateway } from '../events/events.gateway';

import { NotificationsService } from '../notifications/notifications.service';

@Controller('restaurants')
@UseGuards(RolesGuard)
export class RestaurantsController {
  constructor(
    private restaurantsService: RestaurantsService,
    private settingsService: SettingsService,
    private eventsGateway: EventsGateway,
    private notificationsService: NotificationsService,
  ) {}

  @Get('profile')
  @Roles('restaurant')
  getProfile(@CurrentUser() user: any) {
    return this.restaurantsService.getProfile(user.id);
  }

  @Get('zones')
  @Roles('restaurant')
  getZones(@CurrentUser() user: any) {
    return this.restaurantsService.getZones(user.id);
  }

  @Get('settings')
  @Roles('restaurant')
  async getSettings() {
    const s = await this.settingsService.getSettings();
    return { restaurantCommission: (s as any).restaurantCommission ?? 500 };
  }

  @Patch('location')
  @Roles('restaurant')
  updateLocation(
    @CurrentUser() user: any,
    @Body() body: { lat: number; lng: number },
  ) {
    return this.restaurantsService.updateLocation(user.id, body.lat, body.lng);
  }

  @Get('admin')
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  findAll(@Req() req: any) {
    // مدير المحافظة (governorateId != null) يرى مطاعم محافظته فقط
    // Super Admin (governorateId == null) يرى كل المطاعم
    const govId = req.user?.governorateId ?? null;
    return this.restaurantsService.findAll(govId);
  }

  // ═══════════════════════════════════════════════════════
  //  Zone Pricing Endpoints (أسعار التوصيل الديناميكية)
  // ═══════════════════════════════════════════════════════

  /** جلب أسعار التوصيل لمنطقة انطلاق محددة */
  @Get('admin/zone-pricing/:restaurantZoneId')
  @AdminScope({ model: 'restaurantZone', source: 'params', key: 'restaurantZoneId' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getZonePrices(@Param('restaurantZoneId') restaurantZoneId: string) {
    return this.restaurantsService.getZonePrices(restaurantZoneId);
  }

  /** إنشاء أو تحديث سعر توصيل لزوج (منطقة المطعم ← حي التوصيل) */
  @Post('admin/zone-pricing')
  @AdminScope({ model: 'restaurantZone', source: 'body', key: 'restaurantZoneId' }, { model: 'zone', source: 'body', key: 'deliveryZoneId' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  upsertZonePrice(
    @Body() body: {
      restaurantZoneId: string;
      deliveryZoneId: string;
      deliveryPrice: number;
      driverDeduction: number;
    },
  ) {
    return this.restaurantsService.upsertZonePrice(body);
  }

  /** حذف سعر توصيل معين */
  @Delete('admin/zone-pricing/:restaurantZoneId/:deliveryZoneId')
  @AdminScope({ model: 'restaurantZone', source: 'params', key: 'restaurantZoneId' }, { model: 'zone', source: 'params', key: 'deliveryZoneId' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  deleteZonePrice(
    @Param('restaurantZoneId') restaurantZoneId: string,
    @Param('deliveryZoneId') deliveryZoneId: string,
  ) {
    return this.restaurantsService.deleteZonePrice(restaurantZoneId, deliveryZoneId);
  }

  /** استيراد دفعة أسعار توصيل إلى منطقة مطعم */
  @Post('admin/zone-pricing/bulk')
  @AdminScope({ model: 'restaurantZone', source: 'body', key: 'targetRestaurantZoneId' }, { model: 'zone', source: 'body', key: 'items[].deliveryZoneId' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  importZonePrices(
    @Body()
    body: {
      targetRestaurantZoneId: string;
      items: Array<{
        deliveryZoneId: string;
        deliveryPrice: number;
        driverDeduction: number;
      }>;
    },
  ) {
    return this.restaurantsService.importZonePrices(body);
  }

  // ═══════════════════════════════════════════════════════
  //  Per-Restaurant Custom Zone Pricing Endpoints
  // ═══════════════════════════════════════════════════════

  /** جلب أسعار التوصيل المخصصة للمطعم */
  @Get('admin/:id/custom-zone-prices')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getCustomZonePrices(@UuidParam('id') id: string) {
    return this.restaurantsService.getRestaurantCustomZonePrices(id);
  }

  /** تحديث سعر توصيل مخصص لمطعم وحي معين */
  @Post('admin/:id/custom-zone-prices')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' }, { model: 'zone', source: 'body', key: 'deliveryZoneId' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  upsertCustomZonePrice(
    @UuidParam('id') id: string,
    @Body()
    body: {
      deliveryZoneId: string;
      deliveryPrice: number;
      driverDeduction: number;
      isDriverDeductionOverridden?: boolean;
      isFreeDelivery?: boolean;
    },
  ) {
    return this.restaurantsService.upsertRestaurantCustomZonePrice(id, body);
  }

  /** إعادة استيراد القالب الرئيسي للمطعم ومسح التخصيصات */
  @Post('admin/:id/import-custom-zone-prices')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  importCustomZonePricesFromTemplate(@UuidParam('id') id: string) {
    return this.restaurantsService.resetCustomZonePricesFromTemplate(id);
  }

  // ═══════════════════════════════════════════════════════

  @Post('admin/upload')
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'create' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          callback(null, `logo-${uniqueSuffix}${ext}`);
        },
      }),
    }),
  )
  uploadLogo(@UploadedFile() file: any, @Req() req: Request) {
    if (!file) {
      return { url: null };
    }
    return { url: `/uploads/${file.filename}` };
  }

  @Post('admin')
  @AdminScope({ model: 'restaurantZone', source: 'body', key: 'restaurantZoneId', optional: true })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'create' })
  create(
    @CurrentUser() user: any,
    @Body() body: CreateRestaurantDto,
  ) {
    return this.restaurantsService.create({
      ...body,
      adminId: user.id,
      governorateId: user.governorateId ?? body.governorateId ?? null,
    });
  }

  @Post('admin/:id/activate-plan')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const dir = './uploads/contracts';
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
          }
          callback(null, dir);
        },
        filename: (req, file, callback) => {
          const restaurantId = (req as any).params?.id || 'res';
          const ext = extname(file.originalname || '') || '.jpg';
          callback(null, `contract-${restaurantId}-${Date.now()}${ext}`);
        },
      }),
    }),
  )
  async activatePlan(
    @UuidParam('id') id: string,
    @UploadedFile() file: any,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const settings = await this.settingsService.getSettings();
    const requireContractImage = settings.requireRestaurantContractImage !== false;
    if (requireContractImage && !file) {
      throw new BadRequestException('يجب ارفاق صورة العقد او إيصال التحويل المالي لتفعيل الخطة');
    }
    const proofUrl = file ? `/uploads/contracts/${file.filename}` : null;
    const result = await this.restaurantsService.activatePlan(id, {
      planType: body.planType === 'subscription' ? 'subscription' : 'commission',
      amount: Number(body.amount) || 0,
      periodDays: Number(body.periodDays) || 30,
      startsAt: body.startsAt,
      expiresAt: body.expiresAt,
      notes: body.notes,
      proofUrl,
      adminName: user.name || user.phone || 'الأدمن',
    });

    // 1. WebSocket event
    this.eventsGateway.notifyRestaurantApproved(id);

    // 2. FCM Push Notification
    try {
      await this.notificationsService.notifyRestaurantApproved(id);
    } catch (err: any) {
      console.warn(`FCM notifyRestaurantApproved failed: ${err.message}`);
    }

    return result;
  }

  @Patch('admin/:id/status')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  async updateStatus(@UuidParam('id') id: string, @Body() body: { status: string }) {
    const result = await this.restaurantsService.updateStatus(id, body.status);
    if (body.status === 'active') {
      // 1. WebSocket event (تنبيه فوري بالشاشة إذا كان التطبيق مفتوحاً)
      this.eventsGateway.notifyRestaurantApproved(id);

      // 2. FCM Push Notification (إشعار فوري بشريط التنبيهات علوياً)
      try {
        await this.notificationsService.notifyRestaurantApproved(id);
      } catch (err: any) {
        console.warn(`FCM notifyRestaurantApproved failed: ${err.message}`);
      }
    }
    return result;
  }

  @Post('admin/:id/reject')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  async rejectRestaurant(
    @UuidParam('id') id: string,
    @Body() body: { reason?: string },
  ) {
    const reason = body.reason?.trim() || 'تم رفض طلب التسجيل من قبل الإدارة';
    const result = await this.restaurantsService.rejectRestaurant(id, reason);

    // 1. WebSocket event
    this.eventsGateway.notifyRestaurantRejected(id, reason);

    // 2. FCM Push Notification
    try {
      await this.notificationsService.notifyRestaurantRejected(id, reason);
    } catch (err: any) {
      console.warn(`FCM notifyRestaurantRejected failed: ${err.message}`);
    }

    return result;
  }

  @Get('admin/:id/orders')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getRestaurantOrders(
    @UuidParam('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.restaurantsService.getRestaurantOrdersForAdmin(id, from, to);
  }

  @Get('admin/:id')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getById(@UuidParam('id') id: string) {
    return this.restaurantsService.getProfile(id);
  }

  @Put('admin/:id')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' }, { model: 'restaurantZone', source: 'body', key: 'restaurantZoneId', optional: true })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  update(
    @UuidParam('id') id: string,
    @Body() body: UpdateRestaurantDto,
  ) {
    return this.restaurantsService.updateRestaurant(id, body);
  }

  @Delete('admin/:id')
  @AdminScope({ model: 'restaurant', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'delete' })
  delete(@UuidParam('id') id: string) {
    return this.restaurantsService.deleteRestaurant(id);
  }
}
