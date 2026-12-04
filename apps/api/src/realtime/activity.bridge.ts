import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { RedisService } from '../redis/redis.service';
import { ActivityGateway } from './activity.gateway';
import { ACTIVITY_CHANNEL, ActivityEvent, ActivityService } from './activity.service';

@Injectable()
export class ActivityBridge implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ActivityBridge.name);
  private subscriber: Redis | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly gateway: ActivityGateway,
    private readonly activity: ActivityService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      this.subscriber = await this.redis.duplicate();
      await this.subscriber.subscribe(ACTIVITY_CHANNEL);
      this.subscriber.on('message', (channel, message) => {
        if (channel !== ACTIVITY_CHANNEL) return;
        try {
          const event = JSON.parse(message) as ActivityEvent;
          if (event.instanceId !== this.activity.instanceId) this.gateway.broadcast(event);
        } catch {
          /* ignore malformed payload */
        }
      });
    } catch (error) {
      this.logger.warn(`Activity bridge disabled: ${(error as Error).message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined);
  }
}
