import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { ReviewsService } from './reviews.service';
import {
  AdminReviewQueryDto,
  CreateReviewDto,
  ModerateReviewDto,
  ReviewQueryDto,
} from './reviews.dto';

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  list(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Query() query: ReviewQueryDto,
  ): Promise<unknown> {
    return this.reviews.listForProduct(productId, query);
  }

  @ApiBearerAuth()
  @Post('products/:productId/reviews')
  create(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: CreateReviewDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.reviews.create(user.id, productId, dto);
  }

  @ApiBearerAuth()
  @Get('admin/reviews')
  @RequirePermissions('support:read')
  adminList(@Query() query: AdminReviewQueryDto): Promise<unknown> {
    return this.reviews.adminList(query);
  }

  @ApiBearerAuth()
  @Patch('admin/reviews/:id')
  @RequirePermissions('support:write')
  moderate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.reviews.moderate(id, dto.status, user.id);
  }
}
