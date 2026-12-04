import { Module } from '@nestjs/common';
import { RealtimeModule } from '../../realtime/realtime.module';
import { QueuesModule } from '../../queues/queues.module';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { MediaController } from './media.controller';

@Module({
  imports: [RealtimeModule, QueuesModule],
  controllers: [AdminController, MediaController],
  providers: [AdminService],
})
export class AdminModule {}
