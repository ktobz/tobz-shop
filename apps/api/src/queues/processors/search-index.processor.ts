import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { Repository } from 'typeorm';
import { Product } from '../../database/entities';
import { RedisService } from '../../redis/redis.service';
import { QUEUE_SEARCH_INDEX } from '../queue-names';

const SEARCH_PREFIX = 'tobz:search:product:';

@Processor(QUEUE_SEARCH_INDEX)
export class SearchIndexProcessor extends WorkerHost {
  private readonly logger = new Logger(SearchIndexProcessor.name);

  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly redis: RedisService,
  ) {
    super();
  }

  async process(job: Job<{ productId: string }>): Promise<void> {
    if (job.name !== 'index') return;
    const product = await this.products.findOne({ where: { id: job.data.productId } });
    if (!product) {
      await this.redis.del(`${SEARCH_PREFIX}${job.data.productId}`);
      return;
    }
    await this.redis.set(
      `${SEARCH_PREFIX}${product.id}`,
      {
        id: product.id,
        title: product.title,
        slug: product.slug,
        brand: product.brand,
        priceCents: product.priceCents,
        status: product.status,
        tags: product.tags,
      },
      60 * 60 * 24,
    );
    this.logger.debug(`Indexed product ${product.id}`);
  }
}
