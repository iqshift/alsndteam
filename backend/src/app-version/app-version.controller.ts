import {
  Controller,
  Get,
  Put,
  Body,
  Param,
  Post,
  UseInterceptors,
  UploadedFile,
  Res,
  Delete,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { Response } from 'express';
import { join } from 'path';
import { existsSync } from 'fs';
import { AppVersionService } from './app-version.service';
import { Public } from '../common/decorators/public.decorator';

@Controller('app-version')
export class AppVersionController {
  constructor(private readonly service: AppVersionService) {}

  // ─── Public: يُستدعى من التطبيق عند الفتح (بدون JWT) ───
  @Public()
  @Get(':appType')
  getVersion(@Param('appType') appType: string) {
    return this.service.getVersion(appType);
  }

  // ─── Public: تحميل APK مباشرة ───
  @Public()
  @Get('download/:appType')
  downloadApk(@Param('appType') appType: string, @Res() res: Response) {
    const filename = appType === 'driver' ? 'driver.apk' : `${appType}.apk`;
    const filePath = join(process.cwd(), 'uploads', 'apk', filename);

    if (!existsSync(filePath)) {
      return res.status(404).json({ message: 'ملف APK غير موجود بعد، يرجى رفعه من لوحة التحكم' });
    }

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.sendFile(filePath);
  }

  // ─── Admin: تحديث إعدادات النسخة ───
  @Put(':appType')
  upsertVersion(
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
    return this.service.upsertVersion(appType, body);
  }

  // ─── Admin: رفع ملف APK ───
  @Post('upload/:appType')
  @UseInterceptors(
    FileInterceptor('apk', {
      storage: diskStorage({
        destination: join(process.cwd(), 'uploads', 'apk'),
        filename: (req, file, cb) => {
          // الاحتفاظ بالاسم الأصلي للملف المرفوع لمنع استبدال الأسماء والحفاظ على رقم الإصدار
          cb(null, file.originalname);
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
    @Param('appType') appType: string,
    @UploadedFile() file: any,
  ) {
    if (!file) throw new Error('لم يتم رفع أي ملف');

    // إرجاع رابط التحميل المباشر للملف باسمه الفعلي المرفوع
    const downloadUrl = `https://teamsanad.com/download/driver/${file.filename}`;
    return { message: 'تم رفع الملف بنجاح', downloadUrl, size: file.size };
  }

  // ─── Admin: عرض قائمة ملفات الـ APK المرفوعة ───
  @Get('files/:appType')
  listFiles(@Param('appType') appType: string) {
    return this.service.listFiles(appType);
  }

  // ─── Admin: حذف ملف APK محدد ───
  @Delete('files/:appType/:filename')
  deleteFile(
    @Param('appType') appType: string,
    @Param('filename') filename: string,
  ) {
    return this.service.deleteFile(appType, filename);
  }
}
