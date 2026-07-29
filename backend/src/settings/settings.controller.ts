import { Controller, Get, Put, Body, UseGuards, Post, UseInterceptors, UploadedFile } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Public } from '../common/decorators/public.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';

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
  updateSettings(@Body() body: any) {
    return this.settingsService.updateSettings(body);
  }

  @Roles('admin')
  @Permissions({ resource: 'settings', action: 'update' })
  @Post('upload')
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
