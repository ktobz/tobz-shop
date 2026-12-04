import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cart, CartItem, Inventory, Order } from '../../database/entities';
import { PromotionsModule } from '../promotions/promotions.module';
import { ShippingModule } from '../shipping/shipping.module';
import { TaxModule } from '../tax/tax.module';
import { PaymentsModule } from '../payments/payments.module';
import { OrdersModule } from '../orders/orders.module';
import { QueuesModule } from '../../queues/queues.module';
import { RealtimeModule } from '../../realtime/realtime.module';
import { CheckoutService } from './checkout.service';
import { CheckoutController } from './checkout.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Cart, CartItem, Inventory, Order]),
    PromotionsModule,
    ShippingModule,
    TaxModule,
    PaymentsModule,
    OrdersModule,
    QueuesModule,
    RealtimeModule,
  ],
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
