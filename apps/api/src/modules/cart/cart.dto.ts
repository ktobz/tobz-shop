import { IsInt, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class AddCartItemDto {
  @IsUUID()
  variantId: string;

  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

export class UpdateCartItemDto {
  @IsInt()
  @Min(0)
  @Max(50)
  quantity: number;
}

export class ApplyCouponDto {
  @IsString()
  @MaxLength(40)
  code: string;
}
