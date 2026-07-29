
import { Controller, Get, Post, Patch, Put, Delete, Body, Param, Query, UseGuards, UseInterceptors, UploadedFile, Req } from '@nestjs/common';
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
  findAll() {
    return this.restaurantsService.findAll();
  }

  // ═══════════════════════════════════════════════════════
  //  Zone Pricing Endpoints (أسعار التوصيل الديناميكية)
  // ═══════════════════════════════════════════════════════

  /** جلب أسعار التوصيل لمنطقة انطلاق محددة */
  @Get('admin/zone-pricing/:restaurantZoneId')
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getZonePrices(@Param('restaurantZoneId') restaurantZoneId: string) {
    return this.restaurantsService.getZonePrices(restaurantZoneId);
  }

  /** إنشاء أو تحديث سعر توصيل لزوج (منطقة المطعم ← حي التوصيل) */
  @Post('admin/zone-pricing')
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
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'create' })
  create(
    @CurrentUser() user: any,
    @Body() body: CreateRestaurantDto,
  ) {
    return this.restaurantsService.create({
      ...body,
      adminId: user.id,
    });
  }

  @Patch('admin/:id/status')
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
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'read' })
  getById(@UuidParam('id') id: string) {
    return this.restaurantsService.getProfile(id);
  }

  @Put('admin/:id')
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'update' })
  update(
    @UuidParam('id') id: string,
    @Body() body: UpdateRestaurantDto,
  ) {
    return this.restaurantsService.updateRestaurant(id, body);
  }

  @Delete('admin/:id')
  @Roles('admin')
  @Permissions({ resource: 'restaurants', action: 'delete' })
  delete(@UuidParam('id') id: string) {
    return this.restaurantsService.deleteRestaurant(id);
  }
}
