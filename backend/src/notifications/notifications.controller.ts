import { Controller, Post, Body, HttpCode, HttpStatus, UseInterceptors, UploadedFile } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import * as fs from 'fs';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('upload')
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
    }),
  )
  uploadImage(@UploadedFile() file: any) {
    if (!file) {
      return { url: null };
    }
    const path = `/uploads/notifications/${file.filename}`;
    return { url: path };
  }

  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendNotification(
    @Body() payload: {
      target: 'drivers' | 'restaurants' | 'zone_restaurants';
      ids?: string[];
      zoneId?: string;
      title: string;
      body: string;
      imageUrl?: string;
    },
  ) {
    return this.notificationsService.sendCustomNotification(payload);
  }

  @Post('register-token')
  @HttpCode(HttpStatus.OK)
  async registerToken(
    @Body() payload: {
      userId: string;
      userType: 'restaurant' | 'driver';
      token: string;
    },
  ) {
    return this.notificationsService.registerToken(
      payload.userId,
      payload.userType,
      payload.token,
    );
  }

  @Post('templates/get') // استخدام Post أو Get لتجنب قيود الحظر
  @HttpCode(HttpStatus.OK)
  async getTemplates() {
    return this.notificationsService.getTemplates();
  }

  @Post('templates/update')
  @HttpCode(HttpStatus.OK)
  async updateTemplates(@Body() updates: Record<string, { title: string; body: string }>) {
    await this.notificationsService.updateTemplates(updates);
    return { success: true };
  }

  @Post('templates/reset')
  @HttpCode(HttpStatus.OK)
  async resetTemplates(@Body() payload: { key?: string }) {
    await this.notificationsService.resetTemplates(payload.key);
    return { success: true };
  }
}
