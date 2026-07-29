import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { AppVersionService } from './app-version.service';
import { AppVersionController } from './app-version.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { join } from 'path';
import { mkdirSync } from 'fs';

// Ensure upload directory exists
const apkDir = join(process.cwd(), 'uploads', 'apk');
try { mkdirSync(apkDir, { recursive: true }); } catch (_) {}

@Module({
  imports: [
    PrismaModule,
    MulterModule.register({ dest: apkDir }),
  ],
  controllers: [AppVersionController],
  providers: [AppVersionService],
  exports: [AppVersionService],
})
export class AppVersionModule {}
