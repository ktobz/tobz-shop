import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Address,
  Order,
  OrderItem,
  Payment,
  RefreshToken,
  Review,
  Role,
  User,
  Wishlist,
} from '../../database/entities';
import { RealtimeModule } from '../../realtime/realtime.module';
import { UsersService } from './users.service';
import { AdminUsersController, UsersController } from './users.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Role,
      Address,
      RefreshToken,
      Order,
      OrderItem,
      Payment,
      Review,
      Wishlist,
    ]),
    RealtimeModule,
  ],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
