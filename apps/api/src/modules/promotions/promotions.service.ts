import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon, Order } from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { CreateCouponDto, UpdateCouponDto } from './promotions.dto';

export interface CouponValidation {
  coupon: Coupon;
  discountCents: number;
  freeShipping: boolean;
}

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Coupon) private readonly coupons: Repository<Coupon>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly audit: AuditService,
  ) {}

  async validate(
    code: string,
    subtotalCents: number,
    userId?: string | null,
    options: { strict?: boolean } = {},
  ): Promise<CouponValidation> {
    const normalized = code.trim().toUpperCase();
    const coupon = await this.coupons.findOne({ where: { code: normalized } });
    const fail = (message: string): never => {
      if (options.strict) throw new BadRequestException(message);
      throw new BadRequestException(message);
    };

    if (!coupon || !coupon.isActive) fail('Coupon is not valid');
    const now = new Date();
    if (coupon!.startsAt && coupon!.startsAt.getTime() > now.getTime()) fail('Coupon is not active yet');
    if (coupon!.endsAt && coupon!.endsAt.getTime() < now.getTime()) fail('Coupon has expired');
    if (subtotalCents < coupon!.minSubtotalCents) {
      fail(`Coupon requires a minimum subtotal of ${(coupon!.minSubtotalCents / 100).toFixed(2)}`);
    }
    if (coupon!.maxRedemptions !== null && coupon!.timesRedeemed >= coupon!.maxRedemptions) {
      fail('Coupon has reached its redemption limit');
    }
    if (userId && coupon!.perUserLimit !== null) {
      const used = await this.orders.count({ where: { userId, couponId: coupon!.id } });
      if (used >= coupon!.perUserLimit) fail('Coupon usage limit reached for this account');
    }

    let discountCents = 0;
    if (coupon!.type === 'percentage') {
      discountCents = Math.floor((subtotalCents * coupon!.value) / 100);
    } else {
      discountCents = coupon!.value;
    }
    if (coupon!.maxDiscountCents !== null) {
      discountCents = Math.min(discountCents, coupon!.maxDiscountCents);
    }
    discountCents = Math.max(0, Math.min(discountCents, subtotalCents));

    return { coupon: coupon!, discountCents, freeShipping: false };
  }

  async redeem(couponId: string): Promise<void> {
    await this.coupons.increment({ id: couponId }, 'timesRedeemed', 1);
  }

  async release(couponId: string): Promise<void> {
    const coupon = await this.coupons.findOne({ where: { id: couponId } });
    if (coupon && coupon.timesRedeemed > 0) {
      coupon.timesRedeemed -= 1;
      await this.coupons.save(coupon);
    }
  }

  async list(): Promise<Coupon[]> {
    return this.coupons.find({ order: { createdAt: 'DESC' } });
  }

  async create(dto: CreateCouponDto, actorId: string): Promise<Coupon> {
    const existing = await this.coupons.findOne({ where: { code: dto.code } });
    if (existing) throw new BadRequestException('Coupon code already exists');
    const coupon = await this.coupons.save(
      this.coupons.create({
        ...dto,
        description: dto.description ?? null,
        minSubtotalCents: dto.minSubtotalCents ?? 0,
        maxDiscountCents: dto.maxDiscountCents ?? null,
        maxRedemptions: dto.maxRedemptions ?? null,
        perUserLimit: dto.perUserLimit ?? null,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        isActive: dto.isActive ?? true,
        createdBy: actorId,
      }),
    );
    await this.audit.record({
      action: 'coupon.create',
      entityType: 'coupon',
      entityId: coupon.id,
      actorId,
      after: { code: coupon.code, type: coupon.type, value: coupon.value },
    });
    return coupon;
  }

  async update(id: string, dto: UpdateCouponDto, actorId: string): Promise<Coupon> {
    const coupon = await this.coupons.findOne({ where: { id } });
    if (!coupon) throw new NotFoundException('Coupon not found');
    const before = { type: coupon.type, value: coupon.value, isActive: coupon.isActive };
    Object.assign(coupon, {
      description: dto.description ?? coupon.description,
      type: dto.type ?? coupon.type,
      value: dto.value ?? coupon.value,
      minSubtotalCents: dto.minSubtotalCents ?? coupon.minSubtotalCents,
      maxDiscountCents: dto.maxDiscountCents ?? coupon.maxDiscountCents,
      maxRedemptions: dto.maxRedemptions ?? coupon.maxRedemptions,
      perUserLimit: dto.perUserLimit ?? coupon.perUserLimit,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : coupon.startsAt,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : coupon.endsAt,
      isActive: dto.isActive ?? coupon.isActive,
    });
    await this.coupons.save(coupon);
    await this.audit.record({
      action: 'coupon.update',
      entityType: 'coupon',
      entityId: id,
      actorId,
      before,
      after: { type: coupon.type, value: coupon.value, isActive: coupon.isActive },
    });
    return coupon;
  }

  async remove(id: string, actorId: string): Promise<{ ok: true }> {
    const coupon = await this.coupons.findOne({ where: { id } });
    if (!coupon) throw new NotFoundException('Coupon not found');
    await this.coupons.remove(coupon);
    await this.audit.record({
      action: 'coupon.update',
      entityType: 'coupon',
      entityId: id,
      actorId,
      before: { code: coupon.code, deleted: true },
    });
    return { ok: true };
  }
}
