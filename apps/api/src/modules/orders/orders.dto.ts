import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ORDER_STATUSES, OrderStatus } from '../../common/enums';

export class OrderListQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number = 20;
  @IsOptional() @IsIn(ORDER_STATUSES) status?: OrderStatus;
}

export class AdminOrderQueryDto extends OrderListQueryDto {
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

export class TrackOrderQueryDto {
  @IsOptional() @IsString() @MaxLength(320) email?: string;
}

export class TransitionOrderDto {
  @IsIn(ORDER_STATUSES) status: OrderStatus;
  @IsOptional() @IsString() @MaxLength(80) trackingNumber?: string;
  @IsOptional() @IsString() @MaxLength(80) carrier?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ReturnRequestDto {
  @IsString() @MaxLength(500) reason: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) amountCents?: number;
}
