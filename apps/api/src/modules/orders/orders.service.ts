import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  Coupon,
  Inventory,
  Order,
  Payment,
  StockReservation,
} from '../../database/entities';
import { ORDER_TRANSITIONS, OrderStatus } from '../../common/enums';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { PaymentsService } from '../payments/payments.service';
import { JobsService } from '../../queues/jobs.service';
import { paginate } from '../../common/pagination';
import { formatMoney } from '../../common/utils';
import { AdminOrderQueryDto, OrderListQueryDto, ReturnRequestDto, TransitionOrderDto } from './orders.dto';

const TIMELINE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'pending', label: 'Order placed' },
  { status: 'paid', label: 'Payment confirmed' },
  { status: 'processing', label: 'Preparing your order' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' },
];

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Inventory) private readonly inventory: Repository<Inventory>,
    @InjectRepository(StockReservation) private readonly reservations: Repository<StockReservation>,
    @InjectRepository(Coupon) private readonly coupons: Repository<Coupon>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
    private readonly paymentsService: PaymentsService,
    private readonly jobs: JobsService,
  ) {}

  async listForUser(userId: string, query: OrderListQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = { userId };
    if (query.status) where.status = query.status;
    const [orders, total] = await this.orders.findAndCount({
      where,
      relations: { items: true, coupon: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const paymentsByOrder = await this.paymentsByOrder(orders.map((order) => order.id));
    return paginate(
      orders.map((order) => this.serialize(order, paymentsByOrder.get(order.id))),
      total,
      page,
      limit,
    );
  }

  async getForUser(orderNumber: string, userId: string): Promise<Record<string, unknown>> {
    const order = await this.orders.findOne({
      where: { orderNumber, userId },
      relations: { items: true, coupon: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const payments = await this.paymentsByOrder([order.id]);
    return this.serialize(order, payments.get(order.id));
  }

  async track(orderNumber: string, email?: string, userId?: string | null): Promise<Record<string, unknown>> {
    const order = await this.orders.findOne({
      where: { orderNumber },
      relations: { items: true, coupon: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const authorized =
      (userId && order.userId === userId) ||
      (email && order.email.toLowerCase() === email.trim().toLowerCase());
    if (!authorized) throw new NotFoundException('Order not found');
    const payments = await this.paymentsByOrder([order.id]);
    return this.serialize(order, payments.get(order.id));
  }

  async cancelByUser(orderNumber: string, userId: string): Promise<Record<string, unknown>> {
    const order = await this.orders.findOne({ where: { orderNumber, userId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'pending') {
      throw new BadRequestException('Only orders awaiting payment can be cancelled online');
    }
    return this.transition(order.id, { status: 'cancelled' }, userId);
  }

  async requestReturn(
    orderNumber: string,
    userId: string,
    dto: ReturnRequestDto,
  ): Promise<Record<string, unknown>> {
    const order = await this.orders.findOne({ where: { orderNumber, userId } });
    if (!order) throw new NotFoundException('Order not found');
    if (!['shipped', 'delivered'].includes(order.status)) {
      throw new BadRequestException('Only shipped or delivered orders can be returned');
    }
    const updated = await this.transition(order.id, { status: 'returned', note: dto.reason }, userId);
    const refund = await this.paymentsService.requestRefund(
      order.id,
      dto.amountCents ?? order.totalCents,
      `Return: ${dto.reason}`,
      userId,
      false,
    );
    return { ...updated, refund };
  }

  async adminList(query: AdminOrderQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.orders
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'item')
      .leftJoinAndSelect('order.coupon', 'coupon')
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('order.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere('(order.orderNumber ILIKE :search OR order.email ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }
    if (query.from) qb.andWhere('order.createdAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('order.createdAt <= :to', { to: new Date(query.to) });
    const [orders, total] = await qb.getManyAndCount();
    const paymentsByOrder = await this.paymentsByOrder(orders.map((order) => order.id));
    return paginate(
      orders.map((order) => this.serialize(order, paymentsByOrder.get(order.id))),
      total,
      page,
      limit,
    );
  }

  async adminGet(id: string): Promise<Record<string, unknown>> {
    const order = await this.orders.findOne({
      where: { id },
      relations: { items: true, coupon: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const payments = await this.paymentsByOrder([order.id]);
    return this.serialize(order, payments.get(order.id));
  }

  async transition(
    id: string,
    dto: TransitionOrderDto,
    actorId: string | null,
  ): Promise<Record<string, unknown>> {
    await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (!ORDER_TRANSITIONS[order.status].includes(dto.status)) {
        throw new BadRequestException(
          `Cannot transition order from ${order.status} to ${dto.status}`,
        );
      }
      const before = { status: order.status };
      order.status = dto.status;
      const now = new Date();
      if (dto.status === 'paid') order.paidAt = order.paidAt ?? now;
      if (dto.status === 'shipped') {
        order.shippedAt = order.shippedAt ?? now;
        if (dto.trackingNumber) order.trackingNumber = dto.trackingNumber;
        if (dto.carrier) order.carrier = dto.carrier;
      }
      if (dto.status === 'delivered') order.deliveredAt = order.deliveredAt ?? now;
      if (dto.status === 'cancelled') order.cancelledAt = now;
      if (dto.status === 'returned') order.returnedAt = now;
      if (dto.note) order.notes = order.notes ? `${order.notes}\n${dto.note}` : dto.note;
      await manager.save(Order, order);

      if (dto.status === 'cancelled') {
        const rows = await manager.find(StockReservation, {
          where: { orderId: order.id, status: 'reserved' },
        });
        for (const reservation of rows) {
          const inv = await manager.findOne(Inventory, {
            where: { variantId: reservation.variantId },
            lock: { mode: 'pessimistic_write' },
          });
          if (inv) {
            inv.reservedQuantity = Math.max(0, inv.reservedQuantity - reservation.quantity);
            await manager.save(Inventory, inv);
          }
          reservation.status = 'released';
          await manager.save(StockReservation, reservation);
        }
        if (order.couponId) {
          await manager.decrement(Coupon, { id: order.couponId }, 'timesRedeemed', 1);
        }
        await manager.update(
          Payment,
          { orderId: order.id, status: 'requires_payment' },
          { status: 'cancelled' },
        );
      }

      await this.audit.record({
        action: 'order.transition',
        entityType: 'order',
        entityId: order.id,
        actorId,
        before,
        after: { status: order.status, trackingNumber: order.trackingNumber },
      });
    });

    const order = await this.orders.findOne({
      where: { id },
      relations: { items: true, coupon: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (dto.status === 'shipped') {
      this.activity.record({
        type: 'order',
        title: 'Order shipped',
        description: `${order.orderNumber} is on the way`,
        severity: 'info',
        data: { orderId: order.id },
      });
      await this.jobs.email({
        to: order.email,
        subject: `Your tobzshop order ${order.orderNumber} has shipped`,
        template: 'order-shipped',
        html: `<p>Order <strong>${order.orderNumber}</strong> has shipped.</p><p>Tracking: ${order.trackingNumber ?? 'pending'}</p>`,
      });
    } else if (dto.status === 'delivered') {
      this.activity.record({
        type: 'order',
        title: 'Order delivered',
        description: `${order.orderNumber} delivered`,
        severity: 'success',
        data: { orderId: order.id },
      });
    } else if (dto.status === 'cancelled') {
      this.activity.record({
        type: 'order',
        title: 'Order cancelled',
        description: `${order.orderNumber} cancelled`,
        severity: 'warning',
        data: { orderId: order.id },
      });
    }

    const payments = await this.paymentsByOrder([order.id]);
    return this.serialize(order, payments.get(order.id));
  }

  async ordersAwaitingReservationExpiry(): Promise<void> {
    // reserved reservations are released by the scheduled job
    const expired = await this.reservations.find({
      where: { status: 'reserved' },
      take: 100,
    });
    for (const reservation of expired) {
      if (reservation.expiresAt.getTime() > Date.now()) continue;
      await this.dataSource.transaction(async (manager) => {
        const locked = await manager.findOne(StockReservation, {
          where: { id: reservation.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!locked || locked.status !== 'reserved') return;
        const inv = await manager.findOne(Inventory, {
          where: { variantId: locked.variantId },
          lock: { mode: 'pessimistic_write' },
        });
        if (inv) {
          inv.reservedQuantity = Math.max(0, inv.reservedQuantity - locked.quantity);
          await manager.save(Inventory, inv);
        }
        locked.status = 'released';
        await manager.save(StockReservation, locked);
      });
    }
  }

  private async paymentsByOrder(orderIds: string[]): Promise<Map<string, Payment[]>> {
    const map = new Map<string, Payment[]>();
    if (!orderIds.length) return map;
    const rows = await this.payments.find({
      where: { orderId: In(orderIds) },
      order: { createdAt: 'DESC' },
    });
    for (const payment of rows) {
      const list = map.get(payment.orderId) ?? [];
      list.push(payment);
      map.set(payment.orderId, list);
    }
    return map;
  }

  private serialize(order: Order, payments?: Payment[]): Record<string, unknown> {
    const payment = payments?.[0];
    const reachedIndex = TIMELINE_STEPS.findIndex((step) => step.status === order.status);
    const terminal = ['cancelled', 'returned', 'refunded'].includes(order.status);
    const currentIndex = reachedIndex >= 0 ? reachedIndex : TIMELINE_STEPS.length - 1;

    const timeline = TIMELINE_STEPS.map((step, index) => ({
      status: step.status,
      label: step.label,
      at:
        step.status === 'pending'
          ? order.placedAt
          : step.status === 'paid'
            ? order.paidAt
            : step.status === 'shipped'
              ? order.shippedAt
              : step.status === 'delivered'
                ? order.deliveredAt
                : null,
      done: terminal ? index <= currentIndex || Boolean(this.timestampFor(order, step.status)) : index <= currentIndex,
      current: !terminal && index === currentIndex,
    }));
    if (order.status === 'cancelled') {
      timeline.push({ status: 'cancelled', label: 'Cancelled', at: order.cancelledAt, done: true, current: true });
    }
    if (order.status === 'returned') {
      timeline.push({ status: 'returned', label: 'Returned', at: order.returnedAt, done: true, current: true });
    }
    if (order.status === 'refunded') {
      timeline.push({ status: 'refunded', label: 'Refunded', at: order.returnedAt, done: true, current: true });
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      email: order.email,
      userId: order.userId,
      currency: order.currency,
      subtotalCents: order.subtotalCents,
      discountCents: order.discountCents,
      shippingCents: order.shippingCents,
      taxCents: order.taxCents,
      totalCents: order.totalCents,
      coupon: order.coupon ? { code: order.coupon.code, type: order.coupon.type, value: order.coupon.value } : null,
      shippingAddress: order.shippingAddress,
      billingAddress: order.billingAddress,
      items: (order.items ?? []).map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        title: item.productTitle,
        variantLabel: item.variantLabel,
        sku: item.sku,
        image: item.imageUrl,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        totalCents: item.totalCents,
      })),
      tracking: { number: order.trackingNumber, carrier: order.carrier },
      timeline,
      payment: payment ? this.paymentsService.serializePayment(payment) : null,
      notes: order.notes,
      placedAt: order.placedAt,
      paidAt: order.paidAt,
      shippedAt: order.shippedAt,
      deliveredAt: order.deliveredAt,
      cancelledAt: order.cancelledAt,
      returnedAt: order.returnedAt,
      createdAt: order.createdAt,
      formattedTotal: formatMoney(order.totalCents, order.currency),
    };
  }

  private timestampFor(order: Order, status: OrderStatus): Date | null {
    switch (status) {
      case 'pending':
        return order.placedAt;
      case 'paid':
        return order.paidAt;
      case 'shipped':
        return order.shippedAt;
      case 'delivered':
        return order.deliveredAt;
      case 'cancelled':
        return order.cancelledAt;
      case 'returned':
        return order.returnedAt;
      default:
        return null;
    }
  }

  async ensureOwnership(orderId: string, userId: string): Promise<void> {
    const order = await this.orders.findOne({ where: { id: orderId } });
    if (!order || (order.userId && order.userId !== userId)) {
      throw new ForbiddenException('Order does not belong to this account');
    }
  }
}
