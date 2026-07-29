import { Module, forwardRef } from '@nestjs/common';
import { DispatchService } from './dispatch.service';
import { EventsModule } from '../events/events.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [forwardRef(() => EventsModule), NotificationsModule],
  providers: [DispatchService],
  exports: [DispatchService],
})
export class DispatchModule {}

