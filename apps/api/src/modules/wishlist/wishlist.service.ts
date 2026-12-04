import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product, Wishlist } from '../../database/entities';
import { buildProductCard } from '../catalog/catalog.presenter';

@Injectable()
export class WishlistService {
  constructor(
    @InjectRepository(Wishlist) private readonly wishlists: Repository<Wishlist>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  async list(userId: string): Promise<unknown[]> {
    const rows = await this.wishlists.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    if (!rows.length) return [];
    const products = await this.products.find({
      where: { id: In(rows.map((row) => row.productId)) },
      relations: { category: true, images: true, variants: { inventory: true } },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    return rows
      .map((row) => byId.get(row.productId))
      .filter((product): product is Product => Boolean(product))
      .map((product) => buildProductCard(product));
  }

  async add(userId: string, productId: string): Promise<{ ok: true; added: boolean }> {
    const product = await this.products.findOne({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');
    const existing = await this.wishlists.findOne({ where: { userId, productId } });
    if (existing) return { ok: true, added: false };
    await this.wishlists.save(this.wishlists.create({ userId, productId }));
    return { ok: true, added: true };
  }

  async remove(userId: string, productId: string): Promise<{ ok: true }> {
    await this.wishlists.delete({ userId, productId });
    return { ok: true };
  }

  async clear(userId: string): Promise<{ ok: true }> {
    await this.wishlists.delete({ userId });
    return { ok: true };
  }

  async ids(userId: string): Promise<string[]> {
    const rows = await this.wishlists.find({ where: { userId }, select: { productId: true } });
    return rows.map((row) => row.productId);
  }
}
