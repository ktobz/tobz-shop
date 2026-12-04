import { Module } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { ActivityGateway } from './activity.gateway';
import { ActivityBridge } from './activity.bridge';

@Module({
  providers: [ActivityService, ActivityGateway, ActivityBridge],
  exports: [ActivityService, ActivityGateway],
})
export class RealtimeModule {}
