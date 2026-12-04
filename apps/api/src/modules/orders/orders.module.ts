import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Coupon, Inventory, Order, Payment, StockReservation } from '../../database/entities';
import { PaymentsModule } from '../payments/payments.module';
import { QueuesModule } from '../../queues/queues.module';
import { RealtimeModule } from '../../realtime/realtime.module';
import { OrdersService } from './orders.service';
import { AdminOrdersController, OrdersController } from './orders.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, Payment, Inventory, StockReservation, Coupon]),
    PaymentsModule,
    QueuesModule,
    RealtimeModule,
  ],
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
