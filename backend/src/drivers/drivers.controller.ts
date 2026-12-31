import { AdminScope } from '../common/decorators/admin-scope.decorator';
import { Controller, Get, Patch, Delete, Body, Param, UseGuards, UseInterceptors, UploadedFile, Req, Query, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { DriversService } from './drivers.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UuidParam } from '../common/decorators/uuid.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import * as fs from 'fs';

import { NotificationsService } from '../notifications/notifications.service';

@Controller('drivers')
@UseGuards(RolesGuard)
export class DriversController {
  constructor(
    private driversService: DriversService,
    private notificationsService: NotificationsService,
  ) {}

  @Get('profile')
  @Roles('driver')
  getProfile(@CurrentUser() user: any) {
    return this.driversService.getProfile(user.id);
  }

  @Get('stats')
  @Roles('driver')
  getStats(
    @CurrentUser() user: any,
    @Req() req: any,
  ) {
    const period = req.query?.period?.toString() || 'today';
    return this.driversService.getStats(user.id, period);
  }

  @Patch('availability')
  @Roles('driver')
  updateAvailability(
    @CurrentUser() user: any,
    @Body() body: { status: 'available' | 'offline' },
  ) {
    return this.driversService.updateAvailability(user.id, body.status);
  }

  @Patch('photo')
  @Roles('driver')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const dir = './uploads/avatars';
          if (!fs.existsSync(dir)){
            fs.mkdirSync(dir, { recursive: true });
          }
          callback(null, dir);
        },
        filename: (req, file, callback) => {
          const driverId = (req as any).user?.id || 'driver';
          const ext = extname(file.originalname || '') || '.jpg';
          callback(null, `driver-${driverId}-${Date.now()}${ext}`);
        },
      }),
    }),
  )
  async updatePhoto(
    @CurrentUser() user: any,
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('لم يتم استلام أي صورة صالحة للرفع');
    }
    const photoUrl = `/uploads/avatars/${file.filename}`;
    return this.driversService.updatePhoto(user.id, photoUrl);
  }

  @Patch('location')
  @Roles('driver')
  updateLocation(
    @CurrentUser() user: any,
    @Body() body: { lat: number; lng: number },
  ) {
    return this.driversService.updateLocation(user.id, body.lat, body.lng);
  }

  @Get('admin')
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'read' })
  findAll(@Req() req: any) {
    const govId = req.user?.governorateId ?? null;
    return this.driversService.findAll(govId);
  }

  @Get('admin/available')
  @Roles('admin', 'staff')
  @Permissions({ resource: 'drivers', action: 'read' })
  findAvailable(@Req() req: any, @Query('governorateId') queryGovId?: string, @Query('includeBusy') includeBusy?: string) {
    const govId = req.user?.governorateId || queryGovId || null;
    return this.driversService.findAvailable(govId, includeBusy === 'true');
  }

  @Patch('admin/:id/status')
  @AdminScope({ model: 'driver', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'update' })
  async updateStatus(@UuidParam('id') id: string, @Body() body: { status: string }) {
    const result = await this.driversService.updateStatus(id, body.status);
    if (body.status === 'active') {
      try {
        await this.notificationsService.notifyDriverApproved(id);
      } catch (err: any) {
        console.warn(`FCM notifyDriverApproved failed: ${err.message}`);
      }
    }
    return result;
  }

  @Patch('admin/:id')
  @AdminScope({ model: 'driver', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'update' })
  updateDriverByAdmin(
    @UuidParam('id') id: string,
    @Body() body: {
      name?: string;
      phone?: string;
      password?: string;
      photo?: string;
      vehicleType?: string;
      canAcceptBikeOrders?: boolean;
    },
  ) {
    return this.driversService.updateDriverByAdmin(id, body);
  }

  @Patch('admin/:id/photo')
  @AdminScope({ model: 'driver', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'update' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const dir = './uploads/avatars';
          if (!fs.existsSync(dir)){
            fs.mkdirSync(dir, { recursive: true });
          }
          callback(null, dir);
        },
        filename: (req, file, callback) => {
          const driverId = req.params.id;
          const ext = extname(file.originalname);
          callback(null, `driver-${driverId}-${Date.now()}${ext}`);
        },
      }),
    }),
  )
  uploadPhotoByAdmin(
    @UuidParam('id') id: string,
    @UploadedFile() file: any,
  ) {
    const photoUrl = `/uploads/avatars/${file.filename}`;
    return this.driversService.updatePhoto(id, photoUrl);
  }

  @Get('admin/:id/details')
  @AdminScope({ model: 'driver', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'read' })
  getDriverDetails(@UuidParam('id') id: string) {
    return this.driversService.getDriverDetailsForAdmin(id);
  }

  @Delete('admin/:id')
  @AdminScope({ model: 'driver', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'drivers', action: 'delete' })
  deleteDriverByAdmin(@UuidParam('id') id: string) {
    return this.driversService.deleteDriverByAdmin(id);
  }
}
