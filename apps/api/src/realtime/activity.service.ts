import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { RedisService } from '../redis/redis.service';

export const ACTIVITY_EVENT = 'activity.created';
export const ACTIVITY_CHANNEL = 'tobz:activity';

export interface ActivityEvent {
  id: string;
  type: 'order' | 'payment' | 'inventory' | 'support' | 'review' | 'system' | 'auth';
  title: string;
  description: string;
  severity: 'info' | 'success' | 'warning' | 'critical';
  data?: Record<string, unknown>;
  at: string;
  instanceId: string;
}

@Injectable()
export class ActivityService {
  readonly instanceId = randomUUID();

  constructor(
    private readonly events: EventEmitter2,
    private readonly redis: RedisService,
  ) {}

  record(
    input: Omit<ActivityEvent, 'id' | 'at' | 'instanceId'>,
  ): ActivityEvent {
    const event: ActivityEvent = {
      ...input,
      id: randomUUID(),
      at: new Date().toISOString(),
      instanceId: this.instanceId,
    };
    this.events.emit(ACTIVITY_EVENT, event);
    void this.redis.publish(ACTIVITY_CHANNEL, event);
    const client = this.redis.getClient();
    void client
      .lpush('tobz:activity:recent', JSON.stringify(event))
      .then(() => client.ltrim('tobz:activity:recent', 0, 99))
      .catch(() => undefined);
    return event;
  }

  async recent(limit = 30): Promise<ActivityEvent[]> {
    try {
      const raw = await this.redis.getClient().lrange('tobz:activity:recent', 0, limit - 1);
      return raw.map((item) => JSON.parse(item) as ActivityEvent);
    } catch {
      return [];
    }
  }
}
