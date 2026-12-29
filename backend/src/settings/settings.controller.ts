import { Controller, Get, Put, Body, UseGuards, Post, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Public } from '../common/decorators/public.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';

@Controller('settings')
@UseGuards(RolesGuard)
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'read' })
  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'update' })
  @Put()
  @UseGuards(SuperAdminGuard)
  updateSettings(@Body() body: any) {
    return this.settingsService.updateSettings(body);
  }

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'update' })
  @Put('restaurant-fees')
  @UseGuards(SuperAdminGuard)
  updateRestaurantFees(@Body() body: { subscriptionFee?: unknown; registrationFee?: unknown }) {
    const subscriptionFee = Number(body?.subscriptionFee);
    const registrationFee = Number(body?.registrationFee);
    if (!Number.isSafeInteger(subscriptionFee) || subscriptionFee < 0 || !Number.isSafeInteger(registrationFee) || registrationFee < 0) {
      throw new BadRequestException('يجب إدخال مبالغ صحيحة لا تقل عن صفر');
    }
    return this.settingsService.updateRestaurantFees(subscriptionFee, registrationFee);
  }

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'update' })
  @Put('require-contract-image')
  @UseGuards(SuperAdminGuard)
  updateContractImageRequirement(@Body() body: { required?: unknown }) {
    if (typeof body?.required !== 'boolean') {
      throw new BadRequestException('يجب تحديد تشغيل أو إيقاف طلب صورة العقد');
    }
    return this.settingsService.updateContractImageRequirement(body.required);
  }

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'update' })
  @Post('upload')
  @UseGuards(SuperAdminGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          callback(null, `onboarding-${uniqueSuffix}${ext}`);
        },
      }),
    }),
  )
  uploadOnboardingImage(@UploadedFile() file: any) {
    if (!file) {
      return { url: null };
    }
    return { url: `/uploads/${file.filename}` };
  }

  @Public()
  @Get('public')
  getPublicSettings() {
    return this.settingsService.getSettings();
  }
}
