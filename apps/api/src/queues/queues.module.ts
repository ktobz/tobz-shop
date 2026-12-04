import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Inventory, Order, Product } from '../database/entities';
import { RealtimeModule } from '../realtime/realtime.module';
import { JobsService } from './jobs.service';
import { MailerService } from './mailer.service';
import { ALL_QUEUES } from './queue-names';
import { EmailsProcessor } from './processors/emails.processor';
import { InvoicesProcessor } from './processors/invoices.processor';
import { ImagesProcessor } from './processors/images.processor';
import { SearchIndexProcessor } from './processors/search-index.processor';
import { LowStockProcessor } from './processors/low-stock.processor';
import { WebhookRetryProcessor } from './processors/webhook-retry.processor';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('redis.host', 'localhost'),
          port: config.get<number>('redis.port', 6379),
          password: config.get<string>('redis.password') || undefined,
          db: config.get<number>('redis.db', 0),
        },
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2_000 },
          removeOnComplete: 200,
          removeOnFail: 1_000,
        },
      }),
    }),
    ...ALL_QUEUES.map((name) => BullModule.registerQueue({ name })),
    TypeOrmModule.forFeature([Order, Product, Inventory]),
    RealtimeModule,
  ],
  providers: [
    JobsService,
    MailerService,
    EmailsProcessor,
    InvoicesProcessor,
    ImagesProcessor,
    SearchIndexProcessor,
    LowStockProcessor,
    WebhookRetryProcessor,
  ],
  exports: [JobsService, MailerService],
})
export class QueuesModule {}
