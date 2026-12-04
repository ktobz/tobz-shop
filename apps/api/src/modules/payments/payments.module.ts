import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Inventory,
  Order,
  Payment,
  Product,
  Refund,
  StockReservation,
  Variant,
  WebhookEvent,
} from '../../database/entities';
import { QueuesModule } from '../../queues/queues.module';
import { RealtimeModule } from '../../realtime/realtime.module';
import { PaymentsService } from './payments.service';
import {
  AdminPaymentsController,
  PaymentsController,
  WebhooksController,
} from './payments.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      Payment,
      Refund,
      WebhookEvent,
      Inventory,
      StockReservation,
      Variant,
      Product,
    ]),
    QueuesModule,
    RealtimeModule,
  ],
  controllers: [PaymentsController, WebhooksController, AdminPaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
