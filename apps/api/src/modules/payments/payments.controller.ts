import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { SkipCsrf } from '../../common/csrf';
import { PaymentsService } from './payments.service';
import {
  CreateIntentDto,
  MockConfirmDto,
  PaymentsQueryDto,
  RefundRequestDto,
  RejectRefundDto,
} from './payments.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from '../../database/entities';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
  ) {}

  @ApiBearerAuth()
  @Post('intent')
  async createIntent(
    @Body() dto: CreateIntentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    const order = await this.orders.findOne({ where: { id: dto.orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId && order.userId !== user.id && !user.roles.includes('owner')) {
      throw new NotFoundException('Order not found');
    }
    const payment = await this.payments.createIntent(
      order,
      dto.provider,
      `retry_${order.id}_${dto.provider}`,
    );
    return this.payments.serializePayment(payment);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(200)
  @Post('mock/confirm')
  async mockConfirm(@Body() body: MockConfirmDto): Promise<unknown> {
    if (this.config.get<string>('nodeEnv') === 'production') {
      throw new NotFoundException();
    }
    const payment = await this.payments.findByProviderRef(body.reference);
    return this.payments.serializePayment(await this.payments.markPaid(payment.id));
  }
}

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @SkipCsrf()
  @HttpCode(200)
  @Post('stripe')
  stripe(@Req() request: Request): Promise<{ received: true; duplicate?: boolean }> {
    return this.payments.handleWebhook('stripe', this.raw(request), request.headers);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(200)
  @Post('paystack')
  paystack(@Req() request: Request): Promise<{ received: true; duplicate?: boolean }> {
    return this.payments.handleWebhook('paystack', this.raw(request), request.headers);
  }

  private raw(request: Request): Buffer {
    const raw = (request as Request & { rawBody?: Buffer }).rawBody;
    return raw ?? Buffer.from(JSON.stringify(request.body ?? {}));
  }
}

@ApiTags('admin/payments')
@ApiBearerAuth()
@Controller('admin')
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payments')
  @RequirePermissions('payment:read')
  list(@Query() query: PaymentsQueryDto): Promise<unknown> {
    return this.payments.listPayments(query);
  }

  @Get('payments/reconcile')
  @RequirePermissions('payment:read')
  reconcile(): Promise<Record<string, unknown>> {
    return this.payments.reconcile();
  }

  @Post('payments/:id/mark-paid')
  @RequirePermissions('payment:refund')
  async markPaid(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.payments.serializePayment(await this.payments.markPaid(id, user.id));
  }

  @Get('refunds')
  @RequirePermissions('payment:read')
  refunds(@Query('status') status?: string): Promise<unknown> {
    return this.payments.listRefunds(status);
  }

  @Post('orders/:id/refunds')
  @RequirePermissions('payment:refund')
  requestRefund(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RefundRequestDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.payments.requestRefund(
      id,
      dto.amountCents,
      dto.reason,
      user.id,
      dto.autoApprove ?? false,
    );
  }

  @Post('refunds/:id/approve')
  @RequirePermissions('payment:refund')
  approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.payments.approveRefund(id, user.id);
  }

  @Post('refunds/:id/reject')
  @RequirePermissions('payment:refund')
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectRefundDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.payments.rejectRefund(id, user.id, dto.note);
  }
}
