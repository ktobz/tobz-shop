import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public } from '../../common/decorators';
import { CartService } from './cart.service';
import { AddCartItemDto, ApplyCouponDto, UpdateCartItemDto } from './cart.dto';
import { resolveCartIdentity } from './cart-identity';

@ApiTags('cart')
@Controller('cart')
export class CartController {
  constructor(
    private readonly cart: CartService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  get(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<unknown> {
    return this.cart.getCart(this.identity(request, response));
  }

  @Public()
  @Post('items')
  add(
    @Body() dto: AddCartItemDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<unknown> {
    return this.cart.addItem(this.identity(request, response), dto.variantId, dto.quantity);
  }

  @Public()
  @Patch('items/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCartItemDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<unknown> {
    return this.cart.updateItem(this.identity(request, response), id, dto.quantity);
  }

  @Public()
  @Delete('items/:id')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<unknown> {
    return this.cart.removeItem(this.identity(request, response), id);
  }

  @Public()
  @Post('coupon')
  applyCoupon(
    @Body() dto: ApplyCouponDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<unknown> {
    return this.cart.applyCoupon(this.identity(request, response), dto.code);
  }

  @Public()
  @Delete('coupon')
  removeCoupon(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<unknown> {
    return this.cart.removeCoupon(this.identity(request, response));
  }

  @Public()
  @Delete()
  clear(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<unknown> {
    return this.cart.clear(this.identity(request, response));
  }

  @Public()
  @Post('merge')
  merge(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<unknown> {
    return this.cart.merge(this.identity(request, response));
  }

  private identity(request: Request, response: Response) {
    return resolveCartIdentity(request, response, this.config);
  }
}
