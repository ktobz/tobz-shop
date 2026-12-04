import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { REVIEW_STATUSES, ReviewStatus } from '../../common/enums';

export class CreateReviewDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(160) title?: string;
  @IsString() @MinLength(10) @MaxLength(4000) body: string;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsString({ each: true }) images?: string[];
  @IsOptional() @IsString() @MaxLength(32) orderNumber?: string;
}

export class ReviewQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number = 10;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
}

export class AdminReviewQueryDto extends ReviewQueryDto {
  @IsOptional() @IsIn(REVIEW_STATUSES) status?: ReviewStatus;
}

export class ModerateReviewDto {
  @IsIn(REVIEW_STATUSES) status: ReviewStatus;
}

export class WishlistItemDto {
  @IsUUID() productId: string;
}
