import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActivityService } from '../../realtime/activity.service';
import { JobsService } from '../../queues/jobs.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly activity: ActivityService,
    private readonly jobs: JobsService,
    private readonly redis: RedisService,
  ) {}

  async overview(): Promise<Record<string, unknown>> {
    const [today, pending, lowStock, openTickets, pendingRefunds, activeCarts] = await Promise.all([
      this.dataSource.query(
        `SELECT COUNT(*)::int orders, COALESCE(SUM(total_cents),0)::int revenue
         FROM orders WHERE placed_at >= CURRENT_DATE`,
      ),
      this.dataSource.query(`SELECT COUNT(*)::int count FROM orders WHERE status = 'pending'`),
      this.dataSource.query(
        `SELECT COUNT(*)::int count FROM inventory WHERE quantity - reserved_quantity <= low_stock_threshold`,
      ),
      this.dataSource.query(
        `SELECT COUNT(*)::int count FROM support_tickets WHERE status IN ('open','pending')`,
      ),
      this.dataSource.query(`SELECT COUNT(*)::int count FROM refunds WHERE status = 'pending'`),
      this.dataSource.query(
        `SELECT COUNT(*)::int count FROM carts WHERE status = 'active' AND updated_at >= NOW() - INTERVAL '24 hours'`,
      ),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      today: {
        orders: Number(today[0]?.orders ?? 0),
        revenueCents: Number(today[0]?.revenue ?? 0),
      },
      pendingOrders: Number(pending[0]?.count ?? 0),
      lowStockCount: Number(lowStock[0]?.count ?? 0),
      openTickets: Number(openTickets[0]?.count ?? 0),
      pendingRefunds: Number(pendingRefunds[0]?.count ?? 0),
      activeCartsLast24h: Number(activeCarts[0]?.count ?? 0),
      queues: await this.jobs.queueDepths(),
      activity: await this.activity.recent(30),
    };
  }

  async recentActivity(limit = 50): Promise<unknown> {
    return this.activity.recent(Math.min(Math.max(limit, 1), 100));
  }

  async queues(): Promise<unknown> {
    return this.jobs.queueDepths();
  }

  async getViews(userId: string): Promise<Record<string, unknown>> {
    return (await this.redis.get<Record<string, unknown>>(`tobz:views:${userId}`)) ?? {};
  }

  async saveView(userId: string, name: string, filters: Record<string, unknown>): Promise<{ ok: true }> {
    const views = await this.getViews(userId);
    views[name] = { ...filters, savedAt: new Date().toISOString() };
    await this.redis.set(`tobz:views:${userId}`, views);
    return { ok: true };
  }

  async deleteView(userId: string, name: string): Promise<{ ok: true }> {
    const views = await this.getViews(userId);
    delete views[name];
    await this.redis.set(`tobz:views:${userId}`, views);
    return { ok: true };
  }
}
