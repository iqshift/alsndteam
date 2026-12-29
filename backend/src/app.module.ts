import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { DriversModule } from './drivers/drivers.module';
import { OrdersModule } from './orders/orders.module';
import { ZonesModule } from './zones/zones.module';
import { WalletModule } from './wallet/wallet.module';
import { EventsModule } from './events/events.module';
import { DispatchModule } from './dispatch/dispatch.module';
import { ReportsModule } from './reports/reports.module';
import { AuditModule } from './audit/audit.module';
import { SettingsModule } from './settings/settings.module';
import { EmployeesModule } from './employees/employees.module';
import { SupportModule } from './support/support.module';
import { AppVersionModule } from './app-version/app-version.module';
import { NotificationsModule } from './notifications/notifications.module';
import { GovernoratesModule } from './governorates/governorates.module';
import { SettlementsModule } from './settlements/settlements.module';
import { BannersModule } from './banners/banners.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { GovernorateGuard } from './common/guards/governorate.guard';
import { AdminScopeGuard } from './common/guards/admin-scope.guard';

import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000, // 60 ثانية
        limit: 100, // 100 طلب في الدقيقة كحد عام
      },
    ]),
    PrismaModule,
    AuthModule,
    RestaurantsModule,
    DriversModule,
    OrdersModule,
    ZonesModule,
    WalletModule,
    EventsModule,
    DispatchModule,
    ReportsModule,
    AuditModule,
    SettingsModule,
    EmployeesModule,
    SupportModule,
    AppVersionModule,
    NotificationsModule,
    GovernoratesModule,
    SettlementsModule,
    BannersModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    JwtAuthGuard,
    RolesGuard,
    PermissionsGuard,
    GovernorateGuard,
    AdminScopeGuard,
  ],
})
export class AppModule {}

