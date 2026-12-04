import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class AdjustStockDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) quantity?: number;
  @IsOptional() @Type(() => Number) @IsInt() delta?: number;
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class InventoryQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number = 25;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  lowStock?: boolean;
}

export class AdjustInventoryItemDto {
  @IsString() variantId: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) quantity?: number;
  @IsOptional() @Type(() => Number) @IsInt() delta?: number;
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class BulkInventoryDto {
  @IsIn(['preview', 'apply']) mode: 'preview' | 'apply';
  items: AdjustInventoryItemDto[];
}
