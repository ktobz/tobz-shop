import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PAYMENT_PROVIDERS, PaymentProvider } from '../../common/enums';

export class CreateIntentDto {
  @IsUUID() orderId: string;
  @IsIn(PAYMENT_PROVIDERS) provider: PaymentProvider;
}

export class RefundRequestDto {
  @Type(() => Number) @IsInt() @Min(1) amountCents: number;
  @IsString() @MaxLength(500) reason: string;
  @IsOptional() @IsBoolean() autoApprove?: boolean;
}

export class RejectRefundDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class MockConfirmDto {
  @IsString() @MaxLength(160) reference: string;
}

export class PaymentsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number = 25;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() provider?: string;
}
