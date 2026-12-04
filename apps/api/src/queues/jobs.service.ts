import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  EmailJob,
  QUEUE_EMAILS,
  QUEUE_IMAGES,
  QUEUE_INVOICES,
  QUEUE_LOW_STOCK,
  QUEUE_SEARCH_INDEX,
  QUEUE_WEBHOOK_RETRY,
} from './queue-names';

const DEFAULT_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 2_000 },
  removeOnComplete: 200,
  removeOnFail: 1_000,
};

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @InjectQueue(QUEUE_EMAILS) private readonly emails: Queue<EmailJob>,
    @InjectQueue(QUEUE_INVOICES) private readonly invoices: Queue,
    @InjectQueue(QUEUE_IMAGES) private readonly images: Queue,
    @InjectQueue(QUEUE_SEARCH_INDEX) private readonly searchIndex: Queue,
    @InjectQueue(QUEUE_LOW_STOCK) private readonly lowStock: Queue,
    @InjectQueue(QUEUE_WEBHOOK_RETRY) private readonly webhookRetry: Queue,
  ) {}

  async email(data: EmailJob): Promise<void> {
    await this.safeAdd(this.emails, 'send', data);
  }

  async invoice(orderId: string): Promise<void> {
    await this.safeAdd(this.invoices, 'generate', { orderId });
  }

  async optimizeImage(inputPath: string, outputDir: string): Promise<void> {
    await this.safeAdd(this.images, 'optimize', { inputPath, outputDir });
  }

  async indexProduct(productId: string): Promise<void> {
    await this.safeAdd(this.searchIndex, 'index', { productId });
  }

  async scanLowStock(): Promise<void> {
    await this.safeAdd(this.lowStock, 'scan', {});
  }

  async retryWebhook(provider: string, eventId: string): Promise<void> {
    await this.safeAdd(this.webhookRetry, 'retry', { provider, eventId });
  }

  async queueDepths(): Promise<Array<{ name: string; counts: Record<string, number> }>> {
    const queues = [this.emails, this.invoices, this.images, this.searchIndex, this.lowStock, this.webhookRetry];
    return Promise.all(
      queues.map(async (queue) => {
        try {
          return { name: queue.name, counts: await queue.getJobCounts() };
        } catch {
          return { name: queue.name, counts: {} };
        }
      }),
    );
  }

  private async safeAdd(queue: Queue, name: string, data: unknown): Promise<void> {
    try {
      await queue.add(name, data, DEFAULT_JOB_OPTIONS);
    } catch (error) {
      this.logger.warn(`Queue ${queue.name} unavailable, dropping ${name}: ${(error as Error).message}`);
    }
  }
}
