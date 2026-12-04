import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { OrdersService } from './orders.service';
import {
  AdminOrderQueryDto,
  OrderListQueryDto,
  ReturnRequestDto,
  TrackOrderQueryDto,
  TransitionOrderDto,
} from './orders.dto';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: OrderListQueryDto): Promise<unknown> {
    return this.orders.listForUser(user.id, query);
  }

  @Public()
  @Get(':orderNumber/track')
  track(
    @Param('orderNumber') orderNumber: string,
    @Query() query: TrackOrderQueryDto,
    @CurrentUser() user?: AuthUser,
  ): Promise<unknown> {
    return this.orders.track(orderNumber, query.email, user?.id);
  }

  @Get(':orderNumber')
  get(
    @Param('orderNumber') orderNumber: string,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.orders.getForUser(orderNumber, user.id);
  }

  @Post(':orderNumber/cancel')
  cancel(
    @Param('orderNumber') orderNumber: string,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.orders.cancelByUser(orderNumber, user.id);
  }

  @Post(':orderNumber/return')
  requestReturn(
    @Param('orderNumber') orderNumber: string,
    @Body() dto: ReturnRequestDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.orders.requestReturn(orderNumber, user.id, dto);
  }
}

@ApiTags('admin/orders')
@ApiBearerAuth()
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermissions('order:read')
  list(@Query() query: AdminOrderQueryDto): Promise<unknown> {
    return this.orders.adminList(query);
  }

  @Get(':id')
  @RequirePermissions('order:read')
  get(@Param('id', new ParseUUIDPipe()) id: string): Promise<unknown> {
    return this.orders.adminGet(id);
  }

  @Patch(':id/status')
  @RequirePermissions('order:write')
  transition(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransitionOrderDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.orders.transition(id, dto, user.id);
  }
}
