import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  EmailVerificationToken,
  PasswordResetToken,
  RefreshToken,
  Role,
  User,
} from '../../database/entities';
import { RealtimeModule } from '../../realtime/realtime.module';
import { QueuesModule } from '../../queues/queues.module';
import { CsrfService } from '../../common/csrf';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Role,
      RefreshToken,
      PasswordResetToken,
      EmailVerificationToken,
    ]),
    RealtimeModule,
    QueuesModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, CsrfService],
  exports: [AuthService, CsrfService],
})
export class AuthModule {}
