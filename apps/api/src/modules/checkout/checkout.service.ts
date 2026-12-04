import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import {
  Cart,
  CartItem,
  Coupon,
  Inventory,
  Order,
  OrderItem,
  StockReservation,
  Variant,
} from '../../database/entities';
import { AddressSnapshot } from '../../database/entities/order.entity';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { JobsService } from '../../queues/jobs.service';
import { PaymentsService } from '../payments/payments.service';
import { OrdersService } from '../orders/orders.service';
import { ShippingService } from '../shipping/shipping.service';
import { TaxService } from '../tax/tax.service';
import { PromotionsService } from '../promotions/promotions.service';
import { CartIdentity } from '../cart/cart.service';
import { addMinutes, generateOrderNumber, formatMoney } from '../../common/utils';
import { CheckoutQuoteDto, PlaceOrderDto } from './checkout.dto';

interface Line {
  variantId: string;
  productId: string;
  productTitle: string;
  variantLabel: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

@Injectable()
export class CheckoutService {
  constructor(
    @InjectRepository(Cart) private readonly carts: Repository<Cart>,
    @InjectRepository(CartItem) private readonly cartItems: Repository<CartItem>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly promotions: PromotionsService,
    private readonly shipping: ShippingService,
    private readonly tax: TaxService,
    private readonly payments: PaymentsService,
    private readonly orders: OrdersService,
    private readonly jobs: JobsService,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
  ) {}

  async quote(identity: CartIdentity, dto: CheckoutQuoteDto): Promise<Record<string, unknown>> {
    const cart = await this.loadCart(identity);
    if (!cart || !cart.items.length) throw new BadRequestException('Your cart is empty');

    const lines = this.linesFrom(cart.items);
    const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
    const couponCode = dto.couponCode ?? cart.coupon?.code;
    let discountCents = 0;
    let coupon: Record<string, unknown> | null = null;
    if (couponCode) {
      const validation = await this.promotions.validate(couponCode, subtotalCents, identity.userId);
      discountCents = validation.discountCents;
      coupon = {
        code: validation.coupon.code,
        type: validation.coupon.type,
        value: validation.coupon.value,
        discountCents,
      };
    }

    const merchandise = Math.max(0, subtotalCents - discountCents);
    const country = dto.shippingAddress.country.toUpperCase();
    const shippingOptions = this.shipping.quote(
      merchandise,
      country,
      dto.shippingAddress.postalCode,
    );
    const selected =
      shippingOptions.find((option) => option.id === dto.shippingMethod) ?? shippingOptions[0];
    const tax = this.tax.calculate(merchandise, country, dto.shippingAddress.state);

    return {
      currency: cart.currency,
      items: lines,
      subtotalCents,
      discountCents,
      shippingCents: selected.amountCents,
      taxCents: tax.taxCents,
      taxRateBps: tax.rateBps,
      totalCents: merchandise + selected.amountCents + tax.taxCents,
      coupon,
      shippingOptions,
      shippingMethod: selected.id,
      freeShippingThresholdCents: this.config.get<number>(
        'business.freeShippingThresholdCents',
        7500,
      ),
    };
  }

  async place(identity: CartIdentity, dto: PlaceOrderDto): Promise<Record<string, unknown>> {
    const email = (dto.email ?? identity.email ?? '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Email is required for checkout');
    const idempotencyKey = dto.idempotencyKey ?? null;

    if (idempotencyKey) {
      const existing = await this.dataSource.getRepository(Order).findOne({
        where: { idempotencyKey },
      });
      if (existing) {
        const payments = await this.payments.orderPayments(existing.id);
        return {
          idempotent: true,
          order: await this.orders.adminGet(existing.id),
          payment: payments[0] ? this.payments.serializePayment(payments[0]) : null,
        };
      }
    }

    let orderId: string;
    try {
      orderId = await this.createOrderTransaction(identity, dto, email, idempotencyKey);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } }).driverError?.code ===
          '23505' &&
        idempotencyKey
      ) {
        const existing = await this.dataSource.getRepository(Order).findOne({
          where: { idempotencyKey },
        });
        if (existing) {
          const payments = await this.payments.orderPayments(existing.id);
          return {
            idempotent: true,
            order: await this.orders.adminGet(existing.id),
            payment: payments[0] ? this.payments.serializePayment(payments[0]) : null,
          };
        }
      }
      throw error;
    }

    const order = await this.dataSource.getRepository(Order).findOne({
      where: { id: orderId },
      relations: { items: true },
    });
    if (!order) throw new BadRequestException('Order could not be created');

    let payment: Record<string, unknown> | null = null;
    let paymentError: string | null = null;
    try {
      const intent = await this.payments.createIntent(
        order,
        dto.paymentProvider,
        idempotencyKey ? `pay_${idempotencyKey}` : undefined,
      );
      payment = this.payments.serializePayment(intent);
    } catch (error) {
      paymentError = (error as Error).message;
    }

    await this.audit.record({
      action: 'order.create',
      entityType: 'order',
      entityId: order.id,
      actorId: identity.userId ?? null,
      after: {
        orderNumber: order.orderNumber,
        totalCents: order.totalCents,
        provider: dto.paymentProvider,
      },
    });
    this.activity.record({
      type: 'order',
      title: 'New order placed',
      description: `${order.orderNumber} · ${formatMoney(order.totalCents, order.currency)}`,
      severity: 'success',
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        totalCents: order.totalCents,
        email,
      },
    });
    await this.jobs.scanLowStock();

    return {
      order: await this.orders.adminGet(order.id),
      payment,
      paymentError,
    };
  }

  private async createOrderTransaction(
    identity: CartIdentity,
    dto: PlaceOrderDto,
    email: string,
    idempotencyKey: string | null,
  ): Promise<string> {
    if (!identity.userId && !identity.sessionId) {
      throw new BadRequestException('No active cart session');
    }
    return this.dataSource.transaction(async (manager) => {
      const where = identity.userId
        ? { userId: identity.userId, status: 'active' as const }
        : { sessionId: identity.sessionId ?? undefined, status: 'active' as const };
      const cart = await manager.findOne(Cart, {
        where,
        order: { updatedAt: 'DESC' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!cart) throw new BadRequestException('Your cart is empty');

      const items = await manager.find(CartItem, {
        where: { cartId: cart.id },
        relations: { variant: { product: { images: true }, inventory: true } },
      });
      if (!items.length) throw new BadRequestException('Your cart is empty');

      const variantIds = items.map((item) => item.variantId);
      const inventories = await manager
        .createQueryBuilder(Inventory, 'inventory')
        .setLock('pessimistic_write')
        .where('inventory.variant_id IN (:...variantIds)', { variantIds })
        .getMany();
      const inventoryByVariant = new Map(inventories.map((row) => [row.variantId, row]));

      const lines: Line[] = [];
      const shortages: Array<{ variantId: string; available: number; requested: number }> = [];
      for (const item of items) {
        const variant = item.variant;
        if (!variant || !variant.product || !variant.isActive || variant.product.status !== 'active') {
          throw new BadRequestException(`A product in your cart is no longer available`);
        }
        const inventory = inventoryByVariant.get(variant.id);
        const available = inventory ? Math.max(0, inventory.quantity - inventory.reservedQuantity) : 0;
        if (item.quantity > available) {
          shortages.push({ variantId: variant.id, available, requested: item.quantity });
          continue;
        }
        const unitPriceCents = variant.priceCents ?? variant.product.priceCents;
        const images = variant.product.images ?? [];
        const primary = images.find((image) => image.isPrimary) ?? images[0];
        lines.push({
          variantId: variant.id,
          productId: variant.product.id,
          productTitle: variant.product.title,
          variantLabel: variant.title,
          sku: variant.sku,
          imageUrl: primary?.url ?? null,
          quantity: item.quantity,
          unitPriceCents,
          totalCents: unitPriceCents * item.quantity,
        });
      }
      if (shortages.length) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: 'Some items are no longer available in the requested quantity',
          details: { shortages },
        });
      }

      const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
      const couponCode = dto.couponCode ?? cart.coupon?.code;
      let coupon: Coupon | null = null;
      let discountCents = 0;
      if (couponCode) {
        coupon = await manager.findOne(Coupon, { where: { code: couponCode.trim().toUpperCase() } });
        if (
          !coupon ||
          !coupon.isActive ||
          (coupon.startsAt && coupon.startsAt.getTime() > Date.now()) ||
          (coupon.endsAt && coupon.endsAt.getTime() < Date.now()) ||
          subtotalCents < coupon.minSubtotalCents ||
          (coupon.maxRedemptions !== null && coupon.timesRedeemed >= coupon.maxRedemptions)
        ) {
          throw new BadRequestException('Coupon is not valid for this order');
        }
        if (identity.userId && coupon.perUserLimit !== null) {
          const used = await manager.count(Order, {
            where: { userId: identity.userId, couponId: coupon.id },
          });
          if (used >= coupon.perUserLimit) {
            throw new BadRequestException('Coupon usage limit reached for this account');
          }
        }
        discountCents =
          coupon.type === 'percentage'
            ? Math.floor((subtotalCents * coupon.value) / 100)
            : coupon.value;
        if (coupon.maxDiscountCents !== null) {
          discountCents = Math.min(discountCents, coupon.maxDiscountCents);
        }
        discountCents = Math.max(0, Math.min(discountCents, subtotalCents));
      }

      const merchandise = Math.max(0, subtotalCents - discountCents);
      const country = dto.shippingAddress.country.toUpperCase();
      const shippingOption = this.shipping.optionById(
        dto.shippingMethod,
        merchandise,
        country,
        dto.shippingAddress.postalCode,
      );
      const tax = this.tax.calculate(merchandise, country, dto.shippingAddress.state);
      const totalCents = merchandise + shippingOption.amountCents + tax.taxCents;

      const shippingAddress = this.snapshot(dto.shippingAddress);
      const billingAddress = dto.billingAddress
        ? this.snapshot(dto.billingAddress)
        : shippingAddress;

      const order = manager.create(Order, {
        orderNumber: generateOrderNumber(),
        userId: identity.userId ?? null,
        email,
        status: 'pending',
        subtotalCents,
        discountCents,
        shippingCents: shippingOption.amountCents,
        taxCents: tax.taxCents,
        totalCents,
        currency: cart.currency || 'USD',
        couponId: coupon?.id ?? null,
        shippingAddress,
        billingAddress,
        idempotencyKey,
        notes: dto.notes ?? null,
        placedAt: new Date(),
      });
      order.items = lines.map((line) =>
        manager.create(OrderItem, {
          productId: line.productId,
          variantId: line.variantId,
          productTitle: line.productTitle,
          variantLabel: line.variantLabel,
          sku: line.sku,
          imageUrl: line.imageUrl,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          totalCents: line.totalCents,
        }),
      );

      const saved = await manager.save(Order, order);

      const ttlMinutes = this.config.get<number>('business.orderReservationTtlMinutes', 30);
      const expiresAt = addMinutes(new Date(), ttlMinutes);
      for (const line of lines) {
        const inventory = inventoryByVariant.get(line.variantId)!;
        inventory.reservedQuantity += line.quantity;
        await manager.save(Inventory, inventory);
        await manager.save(
          manager.create(StockReservation, {
            orderId: saved.id,
            variantId: line.variantId,
            quantity: line.quantity,
            status: 'reserved',
            expiresAt,
          }),
        );
      }

      if (coupon) await manager.increment(Coupon, { id: coupon.id }, 'timesRedeemed', 1);
      await manager.update(Cart, { id: cart.id }, { status: 'converted' });
      await manager.delete(CartItem, { cartId: cart.id });
      return saved.id;
    });
  }

  private snapshot(address: {
    fullName: string;
    phone?: string | null;
    line1: string;
    line2?: string | null;
    city: string;
    state?: string | null;
    postalCode: string;
    country: string;
  }): AddressSnapshot {
    return {
      fullName: address.fullName,
      phone: address.phone ?? null,
      line1: address.line1,
      line2: address.line2 ?? null,
      city: address.city,
      state: address.state ?? null,
      postalCode: address.postalCode,
      country: address.country.toUpperCase(),
    };
  }

  private linesFrom(items: CartItem[]): Line[] {
    return items
      .filter((item) => item.variant?.product)
      .map((item) => {
        const product = item.variant.product;
        const images = product.images ?? [];
        const primary = images.find((image) => image.isPrimary) ?? images[0];
        const unitPriceCents = item.variant.priceCents ?? product.priceCents;
        return {
          variantId: item.variantId,
          productId: product.id,
          productTitle: product.title,
          variantLabel: item.variant.title,
          sku: item.variant.sku,
          imageUrl: primary?.url ?? null,
          quantity: item.quantity,
          unitPriceCents,
          totalCents: unitPriceCents * item.quantity,
        };
      });
  }

  private async loadCart(identity: CartIdentity): Promise<Cart | null> {
    if (!identity.userId && !identity.sessionId) return null;
    const where = identity.userId
      ? { userId: identity.userId, status: 'active' as const }
      : { sessionId: identity.sessionId ?? undefined, status: 'active' as const };
    return this.carts.findOne({
      where,
      relations: {
        items: { variant: { product: { images: true }, inventory: true } },
        coupon: true,
      },
      order: { updatedAt: 'DESC' },
    });
  }
}
