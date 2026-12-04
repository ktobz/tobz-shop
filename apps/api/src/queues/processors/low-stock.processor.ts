import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { Repository } from 'typeorm';
import { Inventory } from '../../database/entities';
import { ActivityService } from '../../realtime/activity.service';
import { QUEUE_LOW_STOCK } from '../queue-names';

@Processor(QUEUE_LOW_STOCK)
export class LowStockProcessor extends WorkerHost {
  private readonly logger = new Logger(LowStockProcessor.name);

  constructor(
    @InjectRepository(Inventory) private readonly inventory: Repository<Inventory>,
    private readonly activity: ActivityService,
  ) {
    super();
  }

  async process(_job: Job): Promise<void> {
    const rows = await this.inventory
      .createQueryBuilder('inventory')
      .leftJoinAndSelect('inventory.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .where('inventory.quantity - inventory.reserved_quantity <= inventory.low_stock_threshold')
      .andWhere('inventory.quantity > 0')
      .getMany();

    for (const row of rows) {
      this.activity.record({
        type: 'inventory',
        title: 'Low stock alert',
        description: `${row.variant?.product?.title ?? 'Product'} (${row.variant?.sku ?? row.variantId}) has ${row.quantity - row.reservedQuantity} left`,
        severity: 'warning',
        data: { inventoryId: row.id, variantId: row.variantId, available: row.quantity - row.reservedQuantity },
      });
    }
    this.logger.debug(`Low stock scan found ${rows.length} items`);
  }
}
