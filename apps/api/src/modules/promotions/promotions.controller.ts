import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { PromotionsService } from './promotions.service';
import { CreateCouponDto, UpdateCouponDto, ValidateCouponDto } from './promotions.dto';

@ApiTags('promotions')
@Controller()
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Public()
  @HttpCode(200)
  @Post('coupons/validate')
  async validate(@Body() dto: ValidateCouponDto): Promise<Record<string, unknown>> {
    const result = await this.promotions.validate(dto.code, dto.subtotalCents ?? 0);
    return {
      code: result.coupon.code,
      type: result.coupon.type,
      value: result.coupon.value,
      discountCents: result.discountCents,
      minSubtotalCents: result.coupon.minSubtotalCents,
    };
  }

  @ApiBearerAuth()
  @Get('admin/coupons')
  @RequirePermissions('catalog:write')
  list(): Promise<unknown> {
    return this.promotions.list();
  }

  @ApiBearerAuth()
  @Post('admin/coupons')
  @RequirePermissions('catalog:write')
  create(@Body() dto: CreateCouponDto, @CurrentUser() user: AuthUser): Promise<unknown> {
    return this.promotions.create(dto, user.id);
  }

  @ApiBearerAuth()
  @Patch('admin/coupons/:id')
  @RequirePermissions('catalog:write')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.promotions.update(id, dto, user.id);
  }

  @ApiBearerAuth()
  @Delete('admin/coupons/:id')
  @RequirePermissions('catalog:write')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: true }> {
    return this.promotions.remove(id, user.id);
  }
}
