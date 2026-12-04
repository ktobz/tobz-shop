import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Cart, CartItem, Variant } from '../../database/entities';
import { PromotionsService } from '../promotions/promotions.service';
import { availableFor, variantPrice } from '../catalog/catalog.presenter';
import { addDays } from '../../common/utils';

export interface CartIdentity {
  userId?: string | null;
  sessionId?: string | null;
  email?: string | null;
}

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart) private readonly carts: Repository<Cart>,
    @InjectRepository(CartItem) private readonly cartItems: Repository<CartItem>,
    @InjectRepository(Variant) private readonly variants: Repository<Variant>,
    private readonly promotions: PromotionsService,
    private readonly config: ConfigService,
  ) {}

  async getCart(identity: CartIdentity): Promise<Record<string, unknown>> {
    if (identity.userId && identity.sessionId) {
      return this.merge(identity);
    }
    const cart = await this.findCart(identity);
    return this.view(cart, identity);
  }

  async addItem(
    identity: CartIdentity,
    variantId: string,
    quantity: number,
  ): Promise<Record<string, unknown>> {
    const variant = await this.variants.findOne({
      where: { id: variantId },
      relations: { product: true, inventory: true },
    });
    if (!variant || !variant.isActive) throw new NotFoundException('Product variant not found');
    if (variant.product.status !== 'active') throw new BadRequestException('Product is not available');

    const available = availableFor(variant);
    if (available <= 0) throw new BadRequestException('Product is out of stock');

    const cart = (await this.findCart(identity, true))!;
    const existing = cart.items.find((item) => item.variantId === variantId);
    const nextQty = (existing?.quantity ?? 0) + quantity;
    if (nextQty > available) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_STOCK',
        message: `Only ${available} units available`,
        details: { available },
      });
    }

    if (existing) {
      existing.quantity = nextQty;
      existing.unitPriceCents = variantPrice(variant.product, variant);
      await this.cartItems.save(existing);
    } else {
      await this.cartItems.save(
        this.cartItems.create({
          cartId: cart.id,
          variantId,
          quantity,
          unitPriceCents: variantPrice(variant.product, variant),
        }),
      );
    }
    return this.reloadView(cart.id, identity);
  }

  async updateItem(
    identity: CartIdentity,
    itemId: string,
    quantity: number,
  ): Promise<Record<string, unknown>> {
    const cart = await this.findCart(identity, true);
    if (!cart) throw new NotFoundException('Cart not found');
    const item = cart.items.find((row) => row.id === itemId);
    if (!item) throw new NotFoundException('Cart item not found');

    if (quantity === 0) {
      await this.cartItems.remove(item);
      return this.reloadView(cart.id, identity);
    }
    const available = item.variant ? availableFor(item.variant) : 0;
    if (quantity > available) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_STOCK',
        message: `Only ${available} units available`,
        details: { available },
      });
    }
    item.quantity = quantity;
    await this.cartItems.save(item);
    return this.reloadView(cart.id, identity);
  }

  async removeItem(identity: CartIdentity, itemId: string): Promise<Record<string, unknown>> {
    const cart = await this.findCart(identity);
    if (!cart) return this.view(null, identity);
    const item = cart.items.find((row) => row.id === itemId);
    if (item) await this.cartItems.remove(item);
    return this.reloadView(cart.id, identity);
  }

  async applyCoupon(identity: CartIdentity, code: string): Promise<Record<string, unknown>> {
    const cart = await this.findCart(identity, true);
    if (!cart) throw new NotFoundException('Cart not found');
    if (!cart.items.length) throw new BadRequestException('Cart is empty');
    const subtotal = this.subtotalOf(cart);
    const { coupon } = await this.promotions.validate(code, subtotal, identity.userId);
    cart.couponId = coupon.id;
    await this.carts.save(cart);
    return this.reloadView(cart.id, identity);
  }

  async removeCoupon(identity: CartIdentity): Promise<Record<string, unknown>> {
    const cart = await this.findCart(identity);
    if (!cart) return this.view(null, identity);
    cart.couponId = null;
    await this.carts.save(cart);
    return this.reloadView(cart.id, identity);
  }

  async clear(identity: CartIdentity): Promise<{ ok: true }> {
    const cart = await this.findCart(identity);
    if (cart) await this.cartItems.delete({ cartId: cart.id });
    return { ok: true };
  }

  async merge(identity: CartIdentity): Promise<Record<string, unknown>> {
    const { userId, sessionId } = identity;
    if (!userId || !sessionId) return this.view(await this.findCart(identity), identity);

    const guest = await this.carts.findOne({
      where: { sessionId, userId: IsNull(), status: 'active' },
      relations: {
        items: { variant: { product: { images: true }, inventory: true } },
        coupon: true,
      },
    });
    if (!guest) return this.view(await this.findCart(identity), identity);

    let userCart = await this.findCart({ userId }, true);
    if (!userCart) {
      guest.userId = userId;
      guest.sessionId = null;
      await this.carts.save(guest);
      return this.reloadView(guest.id, identity);
    }
    if (userCart.id === guest.id) return this.view(userCart, identity);

    for (const guestItem of guest.items) {
      if (!guestItem.variant) continue;
      const available = availableFor(guestItem.variant);
      const existing = userCart.items.find((item) => item.variantId === guestItem.variantId);
      const desired = (existing?.quantity ?? 0) + guestItem.quantity;
      const finalQty = Math.min(desired, available);
      if (finalQty <= 0) continue;
      if (existing) {
        existing.quantity = finalQty;
        await this.cartItems.save(existing);
      } else {
        await this.cartItems.save(
          this.cartItems.create({
            cartId: userCart.id,
            variantId: guestItem.variantId,
            quantity: finalQty,
            unitPriceCents: guestItem.unitPriceCents,
          }),
        );
      }
    }
    if (!userCart.couponId && guest.couponId) {
      userCart.couponId = guest.couponId;
      await this.carts.save(userCart);
    }
    await this.carts.remove(guest);
    return this.reloadView(userCart.id, identity);
  }

  private async reloadView(cartId: string, identity: CartIdentity): Promise<Record<string, unknown>> {
    const cart = await this.carts.findOne({
      where: { id: cartId },
      relations: {
        items: { variant: { product: { images: true }, inventory: true } },
        coupon: true,
      },
    });
    return this.view(cart, identity);
  }

  private async findCart(identity: CartIdentity, create = false): Promise<Cart | null> {
    const relations = {
      items: { variant: { product: { images: true }, inventory: true } },
      coupon: true,
    } as const;

    if (identity.userId) {
      const cart = await this.carts.findOne({
        where: { userId: identity.userId, status: 'active' },
        relations,
        order: { updatedAt: 'DESC' },
      });
      if (cart || !create) return cart;
      const created = this.carts.create({ userId: identity.userId, status: 'active', currency: 'USD' });
      created.items = [];
      created.coupon = null;
      return this.carts.save(created);
    }

    if (identity.sessionId) {
      const cart = await this.carts.findOne({
        where: { sessionId: identity.sessionId, status: 'active' },
        relations,
      });
      if (cart || !create) return cart;
      const created = this.carts.create({
        sessionId: identity.sessionId,
        status: 'active',
        currency: 'USD',
        expiresAt: addDays(new Date(), 30),
      });
      created.items = [];
      created.coupon = null;
      return this.carts.save(created);
    }
    return null;
  }

  private subtotalOf(cart: Cart): number {
    return cart.items.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );
  }

  private async view(cart: Cart | null, identity: CartIdentity): Promise<Record<string, unknown>> {
    const threshold = this.config.get<number>('business.freeShippingThresholdCents', 7500);
    const flat = this.config.get<number>('business.defaultShippingFlatCents', 799);

    if (!cart) {
      return {
        id: null,
        status: 'active',
        currency: 'USD',
        items: [],
        count: 0,
        subtotalCents: 0,
        discountCents: 0,
        shippingEstimateCents: 0,
        totalCents: 0,
        coupon: null,
        freeShippingThresholdCents: threshold,
        remainingForFreeShippingCents: threshold,
        freeShippingQualified: false,
      };
    }

    const items = cart.items
      .filter((item) => item.variant?.product)
      .map((item) => {
        const product = item.variant.product;
        const images = product.images ?? [];
        const primary = images.find((image) => image.isPrimary) ?? images[0];
        const available = availableFor(item.variant);
        return {
          id: item.id,
          variantId: item.variantId,
          sku: item.variant.sku,
          title: item.variant.title,
          color: item.variant.color,
          colorHex: item.variant.colorHex,
          size: item.variant.size,
          productId: product.id,
          productSlug: product.slug,
          productTitle: product.title,
          image: primary?.url ?? null,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          lineTotalCents: item.unitPriceCents * item.quantity,
          available,
          lowStock: available > 0 && available <= 5,
        };
      });

    const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    let discountCents = 0;
    let coupon: Record<string, unknown> | null = null;
    if (cart.coupon) {
      try {
        const validation = await this.promotions.validate(
          cart.coupon.code,
          subtotalCents,
          identity.userId,
        );
        discountCents = validation.discountCents;
        coupon = {
          id: cart.coupon.id,
          code: cart.coupon.code,
          type: cart.coupon.type,
          value: cart.coupon.value,
          discountCents,
        };
      } catch {
        coupon = {
          id: cart.coupon.id,
          code: cart.coupon.code,
          invalid: true,
        };
      }
    }

    const merchandise = Math.max(0, subtotalCents - discountCents);
    const shippingEstimateCents = merchandise >= threshold || merchandise === 0 ? 0 : flat;

    return {
      id: cart.id,
      status: cart.status,
      currency: cart.currency,
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotalCents,
      discountCents,
      shippingEstimateCents,
      totalCents: merchandise + shippingEstimateCents,
      coupon,
      freeShippingThresholdCents: threshold,
      remainingForFreeShippingCents: Math.max(0, threshold - merchandise),
      freeShippingQualified: merchandise >= threshold,
    };
  }
}
