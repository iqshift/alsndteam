import { Controller, Post, Body, HttpCode, HttpStatus, UseInterceptors, UploadedFile, Req, ForbiddenException, BadRequestException } from '@nestjs/common';
import { isSuperAdmin } from '../common/guards/super-admin.guard';
import { NotificationsService } from './notifications.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import * as fs from 'fs';
import { Roles } from '../common/decorators/roles.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('upload')
  @Roles('admin')
  @Permissions({ resource: 'notifications', action: 'create' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const dir = './uploads/notifications';
          if (!fs.existsSync(dir)){
            fs.mkdirSync(dir, { recursive: true });
          }
          callback(null, dir);
        },
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          callback(null, `notification-${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (req, file, callback) => {
        if (file.mimetype?.startsWith('image/')) {
          callback(null, true);
        } else {
          callback(new Error('يُسمح فقط بملفات الصور'), false);
        }
      },
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadImage(@Req() req: any, @UploadedFile() file: any) {
    this.ensureNotificationSender(req);
    if (!file) {
      return { url: null };
    }
    const path = `/uploads/notifications/${file.filename}`;
    return { url: path };
  }

  @Post('send')
  @Roles('admin')
  @Permissions({ resource: 'notifications', action: 'create' })
  @HttpCode(HttpStatus.OK)
  async sendNotification(
    @Req() req: any,
    @Body() payload: {
      target: 'drivers' | 'restaurants' | 'zone_restaurants';
      ids?: string[];
      zoneId?: string;
      governorateIds?: string[];
      title: string;
      body: string;
      imageUrl?: string;
    },
  ) {
    this.ensureNotificationSender(req);
    if (payload.governorateIds !== undefined && !isSuperAdmin(req.user)) {
      throw new ForbiddenException('اختيار المحافظات متاح للسوبر أدمن فقط');
    }
    if (payload.governorateIds !== undefined && !Array.isArray(payload.governorateIds)) {
      throw new BadRequestException('المحافظات المحددة غير صالحة');
    }
    return this.notificationsService.sendCustomNotification(
      payload, payload.governorateIds !== undefined ? payload.governorateIds : req.user.governorateId ?? null,
    );
  }

  @Post('register-token')
  @HttpCode(HttpStatus.OK)
  async registerToken(
    @Req() req: any,
    @Body() payload: {
      userId: string;
      userType: 'restaurant' | 'driver';
      token: string;
    },
  ) {
    const userType = req.user?.userType;
    const userId = req.user?.id;

    if (!['restaurant', 'driver'].includes(userType)) {
      throw new ForbiddenException('لا يمكن تسجيل توكن إشعارات لهذا النوع من الحسابات');
    }

    if (payload.userId !== userId || payload.userType !== userType) {
      throw new ForbiddenException('لا يمكن تسجيل توكن إشعارات لحساب آخر');
    }

    return this.notificationsService.registerToken(
      userId,
      userType,
      payload.token,
    );
  }

  @Post('unregister-token')
  @HttpCode(HttpStatus.OK)
  async unregisterToken(@Req() req: any, @Body() payload: { token: string }) {
    const { id, userType } = req.user ?? {};
    if (!['restaurant', 'driver'].includes(userType) ||
        typeof payload.token !== 'string' || !payload.token.trim()) {
      throw new ForbiddenException('طلب غير صالح');
    }
    return this.notificationsService.unregisterToken(id, userType, payload.token);
  }

  @Post('templates/get') // استخدام Post أو Get لتجنب قيود الحظر
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async getTemplates(@Req() req: any) {
    this.ensureSuperAdmin(req);
    return this.notificationsService.getTemplates();
  }

  @Post('templates/update')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async updateTemplates(
    @Req() req: any,
    @Body() updates: Record<string, { title: string; body: string }>,
  ) {
    this.ensureSuperAdmin(req);
    await this.notificationsService.updateTemplates(updates);
    return { success: true };
  }

  @Post('templates/reset')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async resetTemplates(
    @Req() req: any,
    @Body() payload: { key?: string },
  ) {
    this.ensureSuperAdmin(req);
    await this.notificationsService.resetTemplates(payload.key);
    return { success: true };
  }

  private ensureNotificationSender(req: any) {
    const user = req.user;
    const hasPermission = user?.role === 'admin' ||
      (user?.role === 'staff' && user?.permissions?.notifications?.create === true);
    if (user?.userType !== 'admin' || !hasPermission || (!isSuperAdmin(user) && !user?.governorateId)) {
      throw new ForbiddenException('لا تملك صلاحية كافية لتنفيذ هذا الإجراء');
    }
  }

  private ensureSuperAdmin(req: any) {
    if (!isSuperAdmin(req.user)) {
      throw new ForbiddenException('هذه الصلاحية للسوبر أدمن فقط');
    }
  }
}
