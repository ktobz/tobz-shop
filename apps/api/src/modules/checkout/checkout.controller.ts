import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public } from '../../common/decorators';
import { resolveCartIdentity } from '../cart/cart-identity';
import { CheckoutService } from './checkout.service';
import { CheckoutQuoteDto, PlaceOrderDto } from './checkout.dto';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('quote')
  quote(
    @Body() dto: CheckoutQuoteDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Record<string, unknown>> {
    return this.checkout.quote(resolveCartIdentity(request, response, this.config), dto);
  }

  @Public()
  @Post('place')
  place(
    @Body() dto: PlaceOrderDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Record<string, unknown>> {
    const headerKey = request.headers['x-idempotency-key'];
    if (!dto.idempotencyKey && typeof headerKey === 'string') dto.idempotencyKey = headerKey;
    return this.checkout.place(resolveCartIdentity(request, response, this.config), dto);
  }
}
