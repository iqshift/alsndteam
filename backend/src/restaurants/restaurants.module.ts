import { Module } from '@nestjs/common';
import { RestaurantsService } from './restaurants.service';
import { RestaurantsController } from './restaurants.controller';
import { SettingsService } from '../settings/settings.service';
import { EventsModule } from '../events/events.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [EventsModule, NotificationsModule],
  controllers: [RestaurantsController],
  providers: [RestaurantsService, SettingsService],
  exports: [RestaurantsService],
})
export class RestaurantsModule {}
