import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { AdminScopeGuard } from './common/guards/admin-scope.guard';

import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api');

  // ─── CORS: السماح فقط للدومينات الموثوقة ───
  const allowedOrigins: (string | RegExp)[] = [
    // الدومين الرسمي للمنصة
    'https://teamsanad.com',
    'https://www.teamsanad.com',

    // لوحة التحكم الفرعية (إن وُجدت)
    'https://admin.teamsanad.com',

    // بيئة التطوير المحلي
    'http://localhost:3001',
    'http://localhost:3000',
    'http://127.0.0.1:3001',
    'http://127.0.0.1:3000',

    // تطبيقات Flutter تُرسل الطلبات مباشرة (HTTP) - لا تمر بالمتصفح فلا تحتاج Origin
    // لكن نضيف IP الشبكة المحلية كاحتياط لبيئة التطوير
    /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/,
    /^http:\/\/10\.0\.\d{1,3}\.\d{1,3}(:\d+)?$/,
  ];

  app.enableCors({
    origin: (origin, callback) => {
      // السماح للطلبات التي لا تحمل Origin (تطبيقات الجوال، Postman، Server-to-Server)
      if (!origin) {
        return callback(null, true);
      }

      const allowed = allowedOrigins.some(o => {
        if (typeof o === 'string') return o === origin;
        if (o instanceof RegExp) return o.test(origin);
        return false;
      });

      if (allowed) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: Origin '${origin}' is not allowed`));
      }
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-Override-Governorate-Id',
      'x-override-governorate-id',
      'x-governorate-view',
    ],
    credentials: true,
    maxAge: 86400, // cache preflight لمدة 24 ساعة
  });
  
  // تقديم الملفات المرفوعة بشكل ثابت عبر الرابط /uploads
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  // تقديم ملفات APK عبر /download/driver/driver.apk
  app.useStaticAssets(join(process.cwd(), 'uploads', 'apk'), {
    prefix: '/download/driver/',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalGuards(app.get(JwtAuthGuard), app.get(RolesGuard), app.get(PermissionsGuard), app.get(AdminScopeGuard));

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Server running on port ${port}`);
}
bootstrap();
