import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import {
  Inventory,
  Order,
  Payment,
  Product,
  Refund,
  StockReservation,
  Variant,
  WebhookEvent,
} from '../../database/entities';
import { PaymentProvider } from '../../common/enums';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { JobsService } from '../../queues/jobs.service';
import { paginate } from '../../common/pagination';
import { formatMoney } from '../../common/utils';
import { PaymentsQueryDto } from './payments.dto';

interface IntentResult {
  providerRef: string;
  providerId?: string;
  clientSecret?: string;
  authorizationUrl?: string;
  raw: Record<string, unknown>;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Refund) private readonly refunds: Repository<Refund>,
    @InjectRepository(WebhookEvent) private readonly webhooks: Repository<WebhookEvent>,
    @InjectRepository(Inventory) private readonly inventory: Repository<Inventory>,
    @InjectRepository(StockReservation) private readonly reservations: Repository<StockReservation>,
    @InjectRepository(Variant) private readonly variants: Repository<Variant>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
    private readonly jobs: JobsService,
  ) {}

  async createIntent(
    order: Order,
    provider: PaymentProvider,
    idempotencyKey?: string,
  ): Promise<Payment> {
    if (idempotencyKey) {
      const existing = await this.payments.findOne({
        where: { orderId: order.id, idempotencyKey },
      });
      if (existing) return existing;
    }
    if (order.status !== 'pending') {
      throw new BadRequestException(`Order ${order.orderNumber} is not awaiting payment`);
    }

    const intent =
      provider === 'stripe'
        ? await this.createStripeIntent(order, idempotencyKey)
        : provider === 'paystack'
          ? await this.createPaystackIntent(order, idempotencyKey)
          : this.createManualIntent(order);

    const payment = await this.payments.save(
      this.payments.create({
        orderId: order.id,
        provider,
        providerRef: intent.providerRef,
        providerId: intent.providerId ?? null,
        status: 'requires_payment',
        amountCents: order.totalCents,
        currency: order.currency,
        idempotencyKey: idempotencyKey ?? null,
        clientSecret: intent.clientSecret ?? null,
        raw: intent.raw,
      }),
    );
    return payment;
  }

  private async createStripeIntent(order: Order, idempotencyKey?: string): Promise<IntentResult> {
    const secret = this.config.get<string>('stripe.secretKey');
    const simulated = !secret;
    if (simulated && this.config.get<string>('nodeEnv') === 'production') {
      throw new BadRequestException('Stripe is not configured');
    }
    if (simulated) {
      const id = `pi_sim_${randomUUID().replace(/-/g, '')}`;
      return {
        providerRef: id,
        clientSecret: `${id}_secret_sim`,
        raw: { simulated: true, provider: 'stripe', orderId: order.id },
      };
    }

    const body = new URLSearchParams({
      amount: String(order.totalCents),
      currency: order.currency.toLowerCase(),
      'automatic_payment_methods[enabled]': 'true',
      'metadata[orderId]': order.id,
      'metadata[orderNumber]': order.orderNumber,
    });
    const response = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': idempotencyKey ?? `order_${order.id}`,
      },
      body,
    });
    if (!response.ok) {
      throw new BadRequestException(`Stripe error: ${await response.text()}`);
    }
    const json = (await response.json()) as { id: string; client_secret: string; status: string };
    return {
      providerRef: json.id,
      clientSecret: json.client_secret,
      raw: { provider: 'stripe', status: json.status },
    };
  }

  private async createPaystackIntent(order: Order, idempotencyKey?: string): Promise<IntentResult> {
    const secret = this.config.get<string>('paystack.secretKey');
    const reference = `tbz_${order.orderNumber}_${randomUUID().slice(0, 8)}`;
    const simulated = !secret;
    if (simulated && this.config.get<string>('nodeEnv') === 'production') {
      throw new BadRequestException('Paystack is not configured');
    }
    if (simulated) {
      const authorizationUrl = `${this.config.get<string>('frontendUrl')}/payment/mock?reference=${reference}`;
      return {
        providerRef: reference,
        clientSecret: reference,
        authorizationUrl,
        raw: { simulated: true, provider: 'paystack', authorizationUrl },
      };
    }

    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: order.email,
        amount: order.totalCents,
        currency: this.config.get<string>('paystack.currency', 'ngn').toUpperCase(),
        reference,
        metadata: { orderId: order.id, orderNumber: order.orderNumber, idempotencyKey },
        callback_url: `${this.config.get<string>('frontendUrl')}/checkout/success?reference=${reference}`,
      }),
    });
    if (!response.ok) {
      throw new BadRequestException(`Paystack error: ${await response.text()}`);
    }
    const json = (await response.json()) as {
      data: { authorization_url: string; access_code: string; reference: string };
    };
    return {
      providerRef: json.data.reference,
      providerId: json.data.access_code,
      clientSecret: json.data.access_code,
      authorizationUrl: json.data.authorization_url,
      raw: { provider: 'paystack', authorizationUrl: json.data.authorization_url },
    };
  }

  private createManualIntent(order: Order): IntentResult {
    const reference = `manual_${order.orderNumber}_${randomUUID().slice(0, 8)}`;
    return {
      providerRef: reference,
      raw: { provider: 'manual', instructions: 'Awaiting manual settlement confirmation' },
    };
  }

  async markPaid(paymentId: string, actorId?: string): Promise<Payment> {
    const payment = await this.dataSource.transaction(async (manager) => {
      const locked = await manager.findOne(Payment, {
        where: { id: paymentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Payment not found');
      if (locked.status === 'succeeded') return locked;

      const order = await manager.findOne(Order, {
        where: { id: locked.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Order not found');

      locked.status = 'succeeded';
      locked.capturedAt = new Date();
      await manager.save(Payment, locked);

      if (order.status === 'pending') {
        order.status = 'paid';
        order.paidAt = new Date();
        await manager.save(Order, order);
      }

      const reservations = await manager.find(StockReservation, {
        where: { orderId: order.id, status: 'reserved' },
      });
      for (const reservation of reservations) {
        const inv = await manager.findOne(Inventory, {
          where: { variantId: reservation.variantId },
          lock: { mode: 'pessimistic_write' },
        });
        if (inv) {
          inv.quantity = Math.max(0, inv.quantity - reservation.quantity);
          inv.reservedQuantity = Math.max(0, inv.reservedQuantity - reservation.quantity);
          await manager.save(Inventory, inv);
        }
        reservation.status = 'committed';
        await manager.save(StockReservation, reservation);

        const variant = await manager.findOne(Variant, { where: { id: reservation.variantId } });
        if (variant) {
          await manager.increment(Product, { id: variant.productId }, 'soldCount', reservation.quantity);
        }
      }
      return locked;
    });

    const order = await this.orders.findOne({
      where: { id: payment.orderId },
      relations: { items: true },
    });
    await this.audit.record({
      action: 'payment.succeeded',
      entityType: 'payment',
      entityId: payment.id,
      actorId: actorId ?? null,
      after: { orderId: payment.orderId, amountCents: payment.amountCents },
    });
    if (order) {
      this.activity.record({
        type: 'payment',
        title: 'Payment captured',
        description: `${formatMoney(payment.amountCents, payment.currency)} for ${order.orderNumber}`,
        severity: 'success',
        data: { orderId: order.id, paymentId: payment.id, amountCents: payment.amountCents },
      });
      await this.jobs.invoice(order.id);
      await this.jobs.email({
        to: order.email,
        subject: `Your tobzshop order ${order.orderNumber} is confirmed`,
        template: 'order-confirmation',
        html: `<div style="font-family:Inter,Arial,sans-serif;color:#111827"><h1 style="color:#00685F">Thank you for your order</h1><p>Order <strong>${order.orderNumber}</strong> is confirmed.</p><p>Total: <strong>${formatMoney(order.totalCents, order.currency)}</strong></p><p>We will email tracking details as soon as your parcel ships.</p></div>`,
        text: `Order ${order.orderNumber} confirmed. Total ${formatMoney(order.totalCents, order.currency)}`,
      });
    }
    return payment;
  }

  async markFailed(providerRef: string, reason?: string): Promise<void> {
    const payment = await this.payments.findOne({ where: { providerRef } });
    if (!payment || payment.status === 'succeeded') return;
    payment.status = 'failed';
    payment.failureReason = reason ?? 'Payment failed';
    await this.payments.save(payment);
    await this.audit.record({
      action: 'payment.failed',
      entityType: 'payment',
      entityId: payment.id,
      after: { providerRef, reason },
    });
    this.activity.record({
      type: 'payment',
      title: 'Payment failed',
      description: `Payment ${providerRef} failed for order ${payment.orderId.slice(0, 8)}`,
      severity: 'critical',
      data: { paymentId: payment.id, orderId: payment.orderId },
    });
  }

  async handleWebhook(
    provider: 'stripe' | 'paystack',
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<{ received: true; duplicate?: boolean }> {
    const payloadString = rawBody.toString('utf8');
    this.verifyWebhook(provider, payloadString, headers);

    let event: Record<string, any>;
    try {
      event = JSON.parse(payloadString) as Record<string, any>;
    } catch {
      throw new BadRequestException('Invalid webhook payload');
    }

    const eventId =
      provider === 'stripe'
        ? String(event.id ?? '')
        : String(event.data?.id ?? event.event ?? event.data?.reference ?? '');
    if (!eventId) throw new BadRequestException('Webhook missing event id');

    const existing = await this.webhooks.findOne({ where: { provider, eventId } });
    if (existing?.status === 'processed') return { received: true, duplicate: true };

    const record =
      existing ??
      (await this.webhooks.save(
        this.webhooks.create({
          provider,
          eventId,
          type: String(event.type ?? event.event ?? 'unknown'),
          payload: event,
          status: 'received',
        }),
      ));
    record.status = 'received';
    record.error = null;
    await this.webhooks.save(record);

    try {
      await this.processEvent(provider, event);
      record.status = 'processed';
      record.processedAt = new Date();
      await this.webhooks.save(record);
      return { received: true };
    } catch (error) {
      record.status = 'failed';
      record.error = (error as Error).message;
      await this.webhooks.save(record);
      this.logger.error(`Webhook ${provider}:${eventId} failed: ${(error as Error).message}`);
      throw new BadRequestException('Webhook processing failed');
    }
  }

  private async processEvent(provider: 'stripe' | 'paystack', event: Record<string, any>): Promise<void> {
    if (provider === 'stripe') {
      const type = String(event.type);
      const object = event.data?.object ?? {};
      if (type === 'payment_intent.succeeded' || type === 'checkout.session.completed') {
        const providerRef = String(object.id ?? object.payment_intent ?? '');
        const payment = await this.payments.findOne({ where: { providerRef } });
        if (payment) await this.markPaid(payment.id);
      } else if (type === 'payment_intent.payment_failed') {
        await this.markFailed(String(object.id ?? ''), object.last_payment_error?.message);
      }
      return;
    }

    const type = String(event.event ?? event.type ?? '');
    const data = event.data ?? {};
    if (type === 'charge.success') {
      const reference = String(data.reference ?? '');
      const payment = await this.payments.findOne({ where: { providerRef: reference } });
      if (payment) await this.markPaid(payment.id);
    } else if (type === 'refund.processed' || type === 'refund.failed') {
      const reference = String(data.transaction_reference ?? data.reference ?? '');
      const refund = await this.refunds.findOne({ where: { providerRef: reference } });
      if (refund && type === 'refund.processed') {
        refund.status = 'processed';
        refund.processedAt = new Date();
        await this.refunds.save(refund);
      }
    }
  }

  private verifyWebhook(
    provider: 'stripe' | 'paystack',
    payload: string,
    headers: Record<string, string | string[] | undefined>,
  ): void {
    const production = this.config.get<string>('nodeEnv') === 'production';

    if (provider === 'stripe') {
      const secret = this.config.get<string>('stripe.webhookSecret');
      if (!secret) {
        if (production) throw new BadRequestException('Stripe webhook secret missing');
        return;
      }
      const header = headers['stripe-signature'];
      const signature = Array.isArray(header) ? header[0] : header;
      if (!signature) throw new BadRequestException('Missing Stripe signature');
      const parts = Object.fromEntries(
        signature.split(',').map((part) => {
          const [key, value] = part.split('=');
          return [key, value];
        }),
      );
      const timestamp = parts['t'];
      const expected = createHmac('sha256', secret)
        .update(`${timestamp}.${payload}`)
        .digest('hex');
      if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
        throw new BadRequestException('Stripe webhook timestamp outside tolerance');
      }
      if (!this.safeEqual(expected, parts['v1'] ?? '')) {
        throw new BadRequestException('Invalid Stripe signature');
      }
      return;
    }

    const secret = this.config.get<string>('paystack.webhookSecret') || this.config.get<string>('paystack.secretKey');
    if (!secret) {
      if (production) throw new BadRequestException('Paystack webhook secret missing');
      return;
    }
    const header = headers['x-paystack-signature'];
    const signature = Array.isArray(header) ? header[0] : header;
    const expected = createHmac('sha512', secret).update(payload).digest('hex');
    if (!signature || !this.safeEqual(expected, signature)) {
      throw new BadRequestException('Invalid Paystack signature');
    }
  }

  private safeEqual(a: string, b: string): boolean {
    const bufferA = Buffer.from(a);
    const bufferB = Buffer.from(b);
    return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
  }

  async requestRefund(
    orderId: string,
    amountCents: number,
    reason: string,
    requestedBy: string | null,
    autoApprove = false,
  ): Promise<Refund> {
    const order = await this.orders.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    const payment = await this.payments.findOne({
      where: { orderId, status: 'succeeded' },
      order: { createdAt: 'DESC' },
    });
    if (!payment) throw new BadRequestException('No captured payment found for this order');

    const processed = await this.refunds
      .createQueryBuilder('refund')
      .select('COALESCE(SUM(refund.amount_cents), 0)', 'sum')
      .where('refund.payment_id = :paymentId', { paymentId: payment.id })
      .andWhere('refund.status IN (:...statuses)', { statuses: ['pending', 'approved', 'processed'] })
      .getRawOne<{ sum: string }>();
    const already = Number(processed?.sum ?? 0);
    if (amountCents + already > payment.amountCents) {
      throw new BadRequestException('Refund exceeds captured amount');
    }

    const threshold = this.config.get<number>('business.refundApprovalThresholdCents', 50000);
    const requiresApproval = !autoApprove && amountCents >= threshold;

    const refund = await this.refunds.save(
      this.refunds.create({
        orderId,
        paymentId: payment.id,
        amountCents,
        reason,
        status: requiresApproval ? 'pending' : 'approved',
        requestedBy,
        approvedBy: requiresApproval ? null : requestedBy,
      }),
    );

    await this.audit.record({
      action: 'payment.refund_requested',
      entityType: 'refund',
      entityId: refund.id,
      actorId: requestedBy,
      after: { orderId, amountCents, requiresApproval },
    });
    this.activity.record({
      type: 'payment',
      title: requiresApproval ? 'Refund awaiting approval' : 'Refund requested',
      description: `${formatMoney(amountCents, order.currency)} on ${order.orderNumber}`,
      severity: requiresApproval ? 'warning' : 'info',
      data: { refundId: refund.id, orderId },
    });

    if (!requiresApproval) return this.processRefund(refund.id, requestedBy);
    return refund;
  }

  async processRefund(refundId: string, actorId: string | null): Promise<Refund> {
    const refund = await this.refunds.findOne({ where: { id: refundId } });
    if (!refund) throw new NotFoundException('Refund not found');
    if (refund.status === 'processed') return refund;
    const payment = refund.paymentId
      ? await this.payments.findOne({ where: { id: refund.paymentId } })
      : null;
    if (!payment) throw new BadRequestException('Refund has no payment');

    await this.executeProviderRefund(payment, refund);

    refund.status = 'processed';
    refund.processedAt = new Date();
    refund.providerRef = refund.providerRef ?? `${payment.providerRef}_refund_${refund.id.slice(0, 8)}`;
    await this.refunds.save(refund);

    const total = await this.refunds
      .createQueryBuilder('refund')
      .select('COALESCE(SUM(refund.amount_cents), 0)', 'sum')
      .where('refund.payment_id = :paymentId', { paymentId: payment.id })
      .andWhere('refund.status = :status', { status: 'processed' })
      .getRawOne<{ sum: string }>();
    const refunded = Number(total?.sum ?? 0);
    payment.status = refunded >= payment.amountCents ? 'refunded' : 'partially_refunded';
    await this.payments.save(payment);

    if (refunded >= payment.amountCents) {
      await this.orders.update({ id: refund.orderId }, { status: 'refunded' });
    }

    await this.audit.record({
      action: 'payment.refund_approved',
      entityType: 'refund',
      entityId: refund.id,
      actorId,
      after: { amountCents: refund.amountCents, refundedTotal: refunded },
    });
    this.activity.record({
      type: 'payment',
      title: 'Refund processed',
      description: `${formatMoney(refund.amountCents, payment.currency)} refunded`,
      severity: 'info',
      data: { refundId: refund.id, orderId: refund.orderId },
    });
    return refund;
  }

  private async executeProviderRefund(payment: Payment, refund: Refund): Promise<void> {
    if (payment.provider === 'stripe') {
      const secret = this.config.get<string>('stripe.secretKey');
      if (!secret) return;
      const body = new URLSearchParams({
        payment_intent: payment.providerRef,
        amount: String(refund.amountCents),
      });
      const response = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `refund_${refund.id}`,
        },
        body,
      });
      if (!response.ok) throw new BadRequestException(`Stripe refund failed: ${await response.text()}`);
      const json = (await response.json()) as { id: string };
      refund.providerRef = json.id;
    } else if (payment.provider === 'paystack') {
      const secret = this.config.get<string>('paystack.secretKey');
      if (!secret) return;
      const response = await fetch('https://api.paystack.co/refund', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction: payment.providerRef, amount: refund.amountCents }),
      });
      if (!response.ok) throw new BadRequestException(`Paystack refund failed: ${await response.text()}`);
      const json = (await response.json()) as { data?: { id?: number } };
      refund.providerRef = String(json.data?.id ?? refund.providerRef ?? '');
    }
  }

  async approveRefund(id: string, actorId: string): Promise<Refund> {
    const refund = await this.refunds.findOne({ where: { id } });
    if (!refund) throw new NotFoundException('Refund not found');
    if (refund.status !== 'pending') throw new BadRequestException('Refund is not awaiting approval');
    refund.status = 'approved';
    refund.approvedBy = actorId;
    await this.refunds.save(refund);
    return this.processRefund(id, actorId);
  }

  async rejectRefund(id: string, actorId: string, note?: string): Promise<Refund> {
    const refund = await this.refunds.findOne({ where: { id } });
    if (!refund) throw new NotFoundException('Refund not found');
    if (refund.status !== 'pending') throw new BadRequestException('Refund is not awaiting approval');
    refund.status = 'rejected';
    refund.note = note ?? null;
    await this.refunds.save(refund);
    await this.audit.record({
      action: 'payment.refund_rejected',
      entityType: 'refund',
      entityId: refund.id,
      actorId,
      after: { note: note ?? null },
    });
    return refund;
  }

  async listPayments(query: PaymentsQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.provider) where.provider = query.provider;
    const [items, total] = await this.payments.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(items.map((payment) => this.serializePayment(payment)), total, page, limit);
  }

  async listRefunds(status?: string): Promise<Refund[]> {
    return this.refunds.find({
      where: status ? { status: status as Refund['status'] } : {},
      relations: { order: true, payment: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async orderPayments(orderId: string): Promise<Payment[]> {
    return this.payments.find({
      where: { orderId },
      order: { createdAt: 'DESC' },
    });
  }

  serializePayment(payment: Payment): Record<string, unknown> {
    const raw = payment.raw ?? {};
    return {
      id: payment.id,
      orderId: payment.orderId,
      provider: payment.provider,
      providerRef: payment.providerRef,
      status: payment.status,
      amountCents: payment.amountCents,
      currency: payment.currency,
      clientSecret: payment.clientSecret,
      authorizationUrl: (raw as Record<string, unknown>).authorizationUrl ?? null,
      capturedAt: payment.capturedAt,
      createdAt: payment.createdAt,
    };
  }

  async reconcile(): Promise<Record<string, unknown>> {
    const stalled = await this.payments
      .createQueryBuilder('payment')
      .innerJoin('orders', 'o', 'o.id = payment.order_id')
      .where('payment.status = :status', { status: 'requires_payment' })
      .andWhere('payment.created_at < NOW() - INTERVAL \'1 hour\'')
      .select(['payment.id', 'payment.order_id', 'payment.provider', 'payment.created_at'])
      .getRawMany();

    const paidWithoutPayment = await this.orders
      .createQueryBuilder('order')
      .leftJoin('payments', 'payment', 'payment.order_id = order.id AND payment.status = :status', {
        status: 'succeeded',
      })
      .where('order.status IN (:...statuses)', { statuses: ['paid', 'processing', 'shipped', 'delivered'] })
      .andWhere('payment.id IS NULL')
      .select(['order.id', 'order.order_number', 'order.status'])
      .getRawMany();

    const failedWebhooks = await this.webhooks.find({
      where: { status: 'failed' },
      order: { receivedAt: 'DESC' },
      take: 25,
    });

    return {
      generatedAt: new Date().toISOString(),
      stalledIntents: stalled,
      paidOrdersWithoutPayment: paidWithoutPayment,
      failedWebhooks: failedWebhooks.map((event) => ({
        provider: event.provider,
        eventId: event.eventId,
        type: event.type,
        error: event.error,
        receivedAt: event.receivedAt,
      })),
    };
  }

  async findById(id: string): Promise<Payment> {
    const payment = await this.payments.findOne({ where: { id } });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  async findByProviderRef(providerRef: string): Promise<Payment> {
    const payment = await this.payments.findOne({ where: { providerRef } });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }
}
