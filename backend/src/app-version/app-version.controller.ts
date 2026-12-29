import { isSuperAdmin, SuperAdminGuard } from '../common/guards/super-admin.guard';
import {
  Controller,
  Get,
  Put,
  Body,
  Param,
  Post,
  UseInterceptors,
  UseGuards,
  UploadedFile,
  Res,
  Delete,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { Response } from 'express';
import { basename, join } from 'path';
import { existsSync } from 'fs';
import { AppVersionService } from './app-version.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('app-version')
export class AppVersionController {
  constructor(private readonly service: AppVersionService) {}

  // ─── Public: تحميل APK مباشرة ───
  @Public()
  @Get('download/:appType')
  downloadApk(@Param('appType') appType: string, @Res() res: Response) {
    this.ensureSafeAppType(appType);
    const filename = appType === 'driver' ? 'driver.apk' : `${appType}.apk`;
    const filePath = join(process.cwd(), 'uploads', 'apk', filename);

    if (!existsSync(filePath)) {
      return res.status(404).json({ message: 'ملف APK غير موجود بعد، يرجى رفعه من لوحة التحكم' });
    }

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.sendFile(filePath);
  }

  // ─── Public: يُستدعى من التطبيق عند الفتح (بدون JWT) ───
  @Public()
  @Get(':appType')
  getVersion(@Param('appType') appType: string) {
    this.ensureSafeAppType(appType);
    return this.service.getVersion(appType);
  }

  // ─── Super Admin: تحديث إعدادات النسخة ───
  @Put(':appType')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  upsertVersion(
    @Req() req: any,
    @Param('appType') appType: string,
    @Body()
    body: {
      currentVersion: string;
      minRequiredVersion: string;
      downloadUrl: string;
      updateMessage?: string;
      forceUpdate: boolean;
    },
  ) {
    this.ensureSuperAdmin(req);
    this.ensureSafeAppType(appType);
    return this.service.upsertVersion(appType, body);
  }

  // ─── Super Admin: رفع ملف APK ───
  @Post('upload/:appType')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('apk', {
      storage: diskStorage({
        destination: join(process.cwd(), 'uploads', 'apk'),
        filename: (req, file, cb) => {
          const safeName = basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
          cb(null, safeName);
        },
      }),
      fileFilter: (req, file, cb) => {
        if (
          file.mimetype === 'application/vnd.android.package-archive' ||
          file.originalname.endsWith('.apk')
        ) {
          cb(null, true);
        } else {
          cb(new Error('يُسمح فقط بملفات APK'), false);
        }
      },
      limits: { fileSize: 200 * 1024 * 1024 }, // 200MB
    }),
  )
  async uploadApk(
    @Req() req: any,
    @Param('appType') appType: string,
    @UploadedFile() file: any,
  ) {
    this.ensureSuperAdmin(req);
    this.ensureSafeAppType(appType);
    if (!file) throw new Error('لم يتم رفع أي ملف');

    // إرجاع رابط التحميل المباشر للملف باسمه الفعلي المرفوع
    const downloadUrl = `https://teamsanad.com/download/driver/${file.filename}`;
    return { message: 'تم رفع الملف بنجاح', downloadUrl, size: file.size };
  }

  // ─── Super Admin: عرض قائمة ملفات الـ APK المرفوعة ───
  @Get('files/:appType')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  listFiles(@Req() req: any, @Param('appType') appType: string) {
    this.ensureSuperAdmin(req);
    this.ensureSafeAppType(appType);
    return this.service.listFiles(appType);
  }

  // ─── Super Admin: حذف ملف APK محدد ───
  @Delete('files/:appType/:filename')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  deleteFile(
    @Req() req: any,
    @Param('appType') appType: string,
    @Param('filename') filename: string,
  ) {
    this.ensureSuperAdmin(req);
    this.ensureSafeAppType(appType);
    return this.service.deleteFile(appType, filename);
  }

  private ensureSuperAdmin(req: any) {
    if (
      !isSuperAdmin(req.user)
    ) {
      throw new ForbiddenException('هذه الصلاحية للسوبر أدمن فقط');
    }
  }

  private ensureSafeAppType(appType: string) {
    if (!/^[a-zA-Z0-9_-]+$/.test(appType)) {
      throw new ForbiddenException('نوع التطبيق غير صالح');
    }
  }
}
