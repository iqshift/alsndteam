import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AppVersionService {
  constructor(private prisma: PrismaService) {}

  async getVersion(appType: string) {
    const record = await this.prisma.appVersion.findUnique({
      where: { appType },
    });
    if (!record) {
      return {
        currentVersion: '1.0.0',
        minRequiredVersion: '1.0.0',
        downloadUrl: appType === 'driver'
          ? 'https://teamsanad.com/download/driver/driver.apk'
          : '',
        updateMessage: 'يرجى تحديث التطبيق للاستمرار في العمل',
        forceUpdate: false,
      };
    }
    return record;
  }

  async upsertVersion(
    appType: string,
    data: {
      currentVersion: string;
      minRequiredVersion: string;
      downloadUrl: string;
      updateMessage?: string;
      forceUpdate: boolean;
    },
  ) {
    return this.prisma.appVersion.upsert({
      where: { appType },
      create: { appType, ...data },
      update: data,
    });
  }

  async listFiles(appType: string) {
    const fs = require('fs');
    const { join, resolve } = require('path');
    const apkDir = resolve(process.cwd(), 'uploads', 'apk');
    if (!fs.existsSync(apkDir)) return [];

    const files = fs.readdirSync(apkDir);
    return files
      .filter((file: string) => file.endsWith('.apk'))
      .map((file: string) => {
        const stats = fs.statSync(join(apkDir, file));
        return {
          filename: file,
          size: stats.size,
          uploadedAt: stats.mtime,
        };
      });
  }

  async deleteFile(appType: string, filename: string) {
    const fs = require('fs');
    const { resolve, sep } = require('path');
    const apkDir = resolve(process.cwd(), 'uploads', 'apk');
    const filePath = resolve(apkDir, filename);

    // التحقق الأمني: عدم الخروج عن مجلد الـ apk
    if (!filePath.startsWith(apkDir + sep)) {
      throw new Error('مسار غير مصرح به');
    }

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return { success: true, message: 'تم حذف الملف بنجاح' };
    } else {
      throw new Error('الملف غير موجود');
    }
  }
}
