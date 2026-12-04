import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { COUPON_TYPES, CouponType } from '../../common/enums';

const upper = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class ValidateCouponDto {
  @Transform(upper)
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Z0-9_-]+$/)
  code: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  subtotalCents?: number;
}

export class CreateCouponDto {
  @Transform(upper)
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Z0-9_-]+$/)
  code: string;

  @IsOptional() @IsString() @MaxLength(160) description?: string;
  @IsIn(COUPON_TYPES) type: CouponType;
  @Type(() => Number) @IsInt() @Min(1) value: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minSubtotalCents?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxDiscountCents?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxRedemptions?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) perUserLimit?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCouponDto {
  @IsOptional() @IsString() @MaxLength(160) description?: string;
  @IsOptional() @IsIn(COUPON_TYPES) type?: CouponType;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) value?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minSubtotalCents?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxDiscountCents?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxRedemptions?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) perUserLimit?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
