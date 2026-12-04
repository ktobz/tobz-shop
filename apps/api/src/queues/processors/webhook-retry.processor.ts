import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUE_WEBHOOK_RETRY } from '../queue-names';

@Processor(QUEUE_WEBHOOK_RETRY)
export class WebhookRetryProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookRetryProcessor.name);

  async process(job: Job<{ provider: string; eventId: string }>): Promise<void> {
    this.logger.warn(
      `Webhook retry requested for ${job.data.provider}:${job.data.eventId} — relying on provider redelivery`,
    );
  }
}
