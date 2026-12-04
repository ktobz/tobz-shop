import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Inventory, Variant } from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { JobsService } from '../../queues/jobs.service';
import { paginate } from '../../common/pagination';
import { AdjustStockDto, InventoryQueryDto } from './inventory.dto';

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(Inventory) private readonly inventory: Repository<Inventory>,
    @InjectRepository(Variant) private readonly variants: Repository<Variant>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
    private readonly jobs: JobsService,
  ) {}

  async list(query: InventoryQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const qb = this.inventory
      .createQueryBuilder('inventory')
      .leftJoinAndSelect('inventory.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .orderBy('inventory.quantity', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.search) {
      qb.andWhere('(variant.sku ILIKE :search OR product.title ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }
    if (query.lowStock) {
      qb.andWhere('inventory.quantity - inventory.reserved_quantity <= inventory.low_stock_threshold');
    }

    const [items, total] = await qb.getManyAndCount();
    return paginate(
      items.map((row) => ({
        id: row.id,
        variantId: row.variantId,
        sku: row.variant?.sku,
        variantTitle: row.variant?.title,
        productId: row.variant?.product?.id,
        productTitle: row.variant?.product?.title,
        quantity: row.quantity,
        reservedQuantity: row.reservedQuantity,
        available: row.quantity - row.reservedQuantity,
        lowStockThreshold: row.lowStockThreshold,
        lowStock: row.quantity - row.reservedQuantity <= row.lowStockThreshold,
        updatedAt: row.updatedAt,
      })),
      total,
      page,
      limit,
    );
  }

  async alerts(): Promise<unknown[]> {
    const rows = await this.inventory
      .createQueryBuilder('inventory')
      .leftJoinAndSelect('inventory.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .where('inventory.quantity - inventory.reserved_quantity <= inventory.low_stock_threshold')
      .orderBy('inventory.quantity', 'ASC')
      .take(50)
      .getMany();
    return rows.map((row) => ({
      variantId: row.variantId,
      sku: row.variant?.sku,
      productTitle: row.variant?.product?.title,
      available: row.quantity - row.reservedQuantity,
      threshold: row.lowStockThreshold,
    }));
  }

  async adjust(variantId: string, dto: AdjustStockDto, actorId: string): Promise<Inventory> {
    if (dto.quantity === undefined && dto.delta === undefined) {
      throw new BadRequestException('Provide quantity or delta');
    }
    const inventory = await this.dataSource.transaction(async (manager) => {
      let row = await manager.findOne(Inventory, {
        where: { variantId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) {
        const variant = await manager.findOne(Variant, { where: { id: variantId } });
        if (!variant) throw new NotFoundException('Variant not found');
        row = manager.create(Inventory, { variantId, quantity: 0, lowStockThreshold: 5 });
      }
      const before = { quantity: row.quantity, lowStockThreshold: row.lowStockThreshold };
      if (dto.quantity !== undefined) row.quantity = dto.quantity;
      if (dto.delta !== undefined) row.quantity = Math.max(0, row.quantity + dto.delta);
      if (row.quantity < row.reservedQuantity) {
        throw new BadRequestException('Cannot set stock below reserved quantity');
      }
      const saved = await manager.save(Inventory, row);
      await this.audit.record({
        action: 'inventory.adjust',
        entityType: 'inventory',
        entityId: saved.id,
        actorId,
        before,
        after: { quantity: saved.quantity, reason: dto.reason ?? null },
      });
      return saved;
    });

    const available = inventory.quantity - inventory.reservedQuantity;
    if (available <= inventory.lowStockThreshold) {
      this.activity.record({
        type: 'inventory',
        title: 'Low stock',
        description: `Variant ${inventory.variantId.slice(0, 8)} has ${available} units available`,
        severity: 'warning',
        data: { variantId, available },
      });
    }
    return inventory;
  }

  async scanLowStock(): Promise<{ ok: true }> {
    await this.jobs.scanLowStock();
    return { ok: true };
  }

  async availability(variantId: string): Promise<{ variantId: string; available: number; inStock: boolean }> {
    const row = await this.inventory.findOne({ where: { variantId } });
    if (!row) return { variantId, available: 0, inStock: false };
    const available = Math.max(0, row.quantity - row.reservedQuantity);
    return { variantId, available, inStock: available > 0 };
  }
}
