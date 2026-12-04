import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RedisService } from '../../redis/redis.service';
import { ActivityService } from '../../realtime/activity.service';

const REVENUE_STATUSES = ['paid', 'processing', 'shipped', 'delivered', 'returned'];

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    private readonly activity: ActivityService,
  ) {}

  async overview(days = 30): Promise<Record<string, unknown>> {
    const safeDays = Math.min(Math.max(days, 1), 365);
    const [series, totals, customers, refunds, paymentStats, lowStock, topProducts, funnel, cohorts, recentOrders, zeroResults] =
      await Promise.all([
        this.revenueSeries(safeDays),
        this.totals(safeDays),
        this.customerCount(),
        this.refundSum(safeDays),
        this.paymentStats(safeDays),
        this.lowStockCount(),
        this.topProducts(safeDays),
        this.funnelCounts(safeDays),
        this.cohorts(),
        this.recentOrders(),
        this.zeroSearches(),
      ]);

    const last7 = await this.windowRevenue(7, 0);
    const previous7 = await this.windowRevenue(7, 7);
    const last7Refunds = await this.refundSumWindow(7, 0);
    const previous7Refunds = await this.refundSumWindow(7, 7);
    const failedCheckouts = await this.failedCheckouts24h();
    const anomalies = this.detectAnomalies({
      lastRevenue: last7,
      previousRevenue: previous7,
      lastRefunds: last7Refunds,
      previousRefunds: previous7Refunds,
      failedCheckouts,
      lowStock,
    });

    const paymentSuccessRate = paymentStats.total
      ? Math.round((paymentStats.succeeded / paymentStats.total) * 1000) / 10
      : 0;
    const aovCents = totals.orders ? Math.round(totals.revenue / totals.orders) : 0;

    return {
      generatedAt: new Date().toISOString(),
      rangeDays: safeDays,
      kpis: {
        revenueCents: totals.revenue,
        orders: totals.orders,
        aovCents,
        newCustomers: customers.newCustomers,
        totalCustomers: customers.total,
        refundsCents: refunds,
        paymentSuccessRate,
        lowStockCount: lowStock,
        openTickets: await this.openTickets(),
        pendingRefunds: await this.pendingRefunds(),
      },
      revenueSeries: series,
      topProducts,
      funnel,
      cohorts,
      recentOrders,
      search: { zeroResults },
      anomalies,
      forecast: this.forecast(series, safeDays),
      activity: await this.activity.recent(20),
    };
  }

  private async revenueSeries(days: number): Promise<Array<{ date: string; revenueCents: number; orders: number }>> {
    const rows = await this.dataSource.query(
      `
      SELECT to_char(d, 'YYYY-MM-DD') AS date,
             COALESCE(o.revenue, 0)::int AS revenue,
             COALESCE(o.orders, 0)::int AS orders
      FROM generate_series(
             (CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day')::date,
             CURRENT_DATE,
             INTERVAL '1 day'
           ) d
      LEFT JOIN (
        SELECT date_trunc('day', placed_at)::date AS day,
               SUM(total_cents)::int AS revenue,
               COUNT(*)::int AS orders
        FROM orders
        WHERE status = ANY($2::text[])
          AND placed_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'
        GROUP BY 1
      ) o ON o.day = d::date
      ORDER BY d
      `,
      [days, REVENUE_STATUSES],
    );
    return rows.map((row: Record<string, unknown>) => ({
      date: String(row.date),
      revenueCents: Number(row.revenue),
      orders: Number(row.orders),
    }));
  }

  private async totals(days: number): Promise<{ revenue: number; orders: number }> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(SUM(total_cents),0)::int revenue, COUNT(*)::int orders
       FROM orders
       WHERE status = ANY($2::text[])
         AND placed_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'`,
      [days, REVENUE_STATUSES],
    );
    return { revenue: Number(rows[0]?.revenue ?? 0), orders: Number(rows[0]?.orders ?? 0) };
  }

  private async customerCount(): Promise<{ newCustomers: number; total: number }> {
    const rows = await this.dataSource.query(
      `SELECT
         COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '30 days')::int AS new_customers,
         COUNT(*)::int AS total
       FROM users WHERE status <> 'deleted'`,
    );
    return {
      newCustomers: Number(rows[0]?.new_customers ?? 0),
      total: Number(rows[0]?.total ?? 0),
    };
  }

  private async refundSum(days: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(SUM(amount_cents),0)::int sum FROM refunds
       WHERE status = 'processed'
         AND created_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'`,
      [days],
    );
    return Number(rows[0]?.sum ?? 0);
  }

  private async paymentStats(days: number): Promise<{ total: number; succeeded: number }> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int total,
              COUNT(*) FILTER (WHERE status = 'succeeded')::int succeeded
       FROM payments WHERE created_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'`,
      [days],
    );
    return { total: Number(rows[0]?.total ?? 0), succeeded: Number(rows[0]?.succeeded ?? 0) };
  }

  private async lowStockCount(): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int count FROM inventory
       WHERE quantity - reserved_quantity <= low_stock_threshold`,
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async topProducts(days: number): Promise<unknown[]> {
    return this.dataSource.query(
      `SELECT oi.product_id AS "productId", oi.product_title AS title,
              SUM(oi.quantity)::int AS quantity, SUM(oi.total_cents)::int AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status = ANY($2::text[])
         AND o.placed_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'
       GROUP BY 1, 2
       ORDER BY revenue DESC
       LIMIT 6`,
      [days, REVENUE_STATUSES],
    );
  }

  private async funnelCounts(days: number): Promise<Record<string, number>> {
    const rows = await this.dataSource.query(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
        COUNT(*) FILTER (WHERE status IN ('paid','processing','shipped','delivered'))::int AS paid,
        COUNT(*) FILTER (WHERE status IN ('shipped','delivered'))::int AS shipped,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
        COUNT(*)::int AS created
       FROM orders WHERE placed_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'`,
      [days],
    );
    const carts = await this.dataSource.query(
      `SELECT COUNT(*)::int count FROM carts
       WHERE created_at >= CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day'`,
      [days],
    );
    return {
      carts: Number(carts[0]?.count ?? 0),
      orders: Number(rows[0]?.created ?? 0),
      paid: Number(rows[0]?.paid ?? 0),
      shipped: Number(rows[0]?.shipped ?? 0),
      delivered: Number(rows[0]?.delivered ?? 0),
    };
  }

  private async cohorts(): Promise<unknown[]> {
    return this.dataSource.query(
      `SELECT to_char(date_trunc('month', u.created_at), 'YYYY-MM') AS cohort,
              COUNT(DISTINCT u.id)::int AS customers,
              COUNT(DISTINCT o.id)::int AS orders,
              COALESCE(SUM(o.total_cents),0)::int AS revenue
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id AND o.status = ANY($1::text[])
       WHERE u.created_at >= CURRENT_DATE - INTERVAL '6 months'
       GROUP BY 1
       ORDER BY 1`,
      [REVENUE_STATUSES],
    );
  }

  private async recentOrders(): Promise<unknown[]> {
    return this.dataSource.query(
      `SELECT id, order_number AS "orderNumber", email, status,
              total_cents AS "totalCents", currency, created_at AS "createdAt"
       FROM orders ORDER BY created_at DESC LIMIT 8`,
    );
  }

  private async zeroSearches(): Promise<Array<{ term: string; count: number }>> {
    try {
      const rows = await this.redis
        .getClient()
        .zrevrange('tobz:search:zero', 0, 9, 'WITHSCORES');
      const result: Array<{ term: string; count: number }> = [];
      for (let i = 0; i < rows.length; i += 2) {
        result.push({ term: rows[i], count: Number(rows[i + 1]) });
      }
      return result;
    } catch {
      return [];
    }
  }

  private async windowRevenue(days: number, offsetDays: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(SUM(total_cents),0)::int revenue FROM orders
       WHERE status = ANY($3::text[])
         AND placed_at >= CURRENT_DATE - ($1::int + $2::int) * INTERVAL '1 day'
         AND placed_at < CURRENT_DATE - $2::int * INTERVAL '1 day'`,
      [days, offsetDays, REVENUE_STATUSES],
    );
    return Number(rows[0]?.revenue ?? 0);
  }

  private async refundSumWindow(days: number, offsetDays: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(SUM(amount_cents),0)::int sum FROM refunds
       WHERE status = 'processed'
         AND created_at >= CURRENT_DATE - ($1::int + $2::int) * INTERVAL '1 day'
         AND created_at < CURRENT_DATE - $2::int * INTERVAL '1 day'`,
      [days, offsetDays],
    );
    return Number(rows[0]?.sum ?? 0);
  }

  private async failedCheckouts24h(): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int count FROM payments
       WHERE status = 'failed' AND created_at >= NOW() - INTERVAL '24 hours'`,
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async openTickets(): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int count FROM support_tickets WHERE status IN ('open','pending')`,
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async pendingRefunds(): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int count FROM refunds WHERE status = 'pending'`,
    );
    return Number(rows[0]?.count ?? 0);
  }

  private detectAnomalies(input: {
    lastRevenue: number;
    previousRevenue: number;
    lastRefunds: number;
    previousRefunds: number;
    failedCheckouts: number;
    lowStock: number;
  }): Array<Record<string, unknown>> {
    const anomalies: Array<Record<string, unknown>> = [];
    if (input.previousRevenue > 0) {
      const change = (input.lastRevenue - input.previousRevenue) / input.previousRevenue;
      if (change <= -0.3) {
        anomalies.push({
          type: 'revenue_drop',
          severity: 'critical',
          title: 'Revenue dropped sharply',
          description: `Revenue is ${Math.abs(Math.round(change * 100))}% below the previous 7 days`,
          value: input.lastRevenue,
          previous: input.previousRevenue,
        });
      } else if (change >= 0.5) {
        anomalies.push({
          type: 'revenue_spike',
          severity: 'info',
          title: 'Revenue is surging',
          description: `Revenue is ${Math.round(change * 100)}% above the previous 7 days`,
          value: input.lastRevenue,
          previous: input.previousRevenue,
        });
      }
    }
    if (input.lastRefunds > 0 && input.lastRefunds >= input.previousRefunds * 1.8) {
      anomalies.push({
        type: 'refund_spike',
        severity: 'warning',
        title: 'Refund volume spike',
        description: 'Processed refunds are up sharply week over week',
        value: input.lastRefunds,
        previous: input.previousRefunds,
      });
    }
    if (input.failedCheckouts >= 5) {
      anomalies.push({
        type: 'checkout_failures',
        severity: 'critical',
        title: 'Elevated checkout failures',
        description: `${input.failedCheckouts} payments failed in the last 24 hours`,
        value: input.failedCheckouts,
      });
    }
    if (input.lowStock >= 10) {
      anomalies.push({
        type: 'low_stock',
        severity: 'warning',
        title: 'Many SKUs are low on stock',
        description: `${input.lowStock} inventory records are at or below threshold`,
        value: input.lowStock,
      });
    }
    return anomalies;
  }

  private forecast(series: Array<{ date: string; revenueCents: number }>, days: number): unknown[] {
    const values = series.filter((row) => days <= 30 || true).map((row) => row.revenueCents);
    if (values.length < 3) return [];
    const n = values.length;
    const meanX = (n - 1) / 2;
    const meanY = values.reduce((sum, value) => sum + value, 0) / n;
    let covariance = 0;
    let variance = 0;
    for (let i = 0; i < n; i += 1) {
      covariance += (i - meanX) * (values[i] - meanY);
      variance += (i - meanX) ** 2;
    }
    const slope = variance ? covariance / variance : 0;
    const intercept = meanY - slope * meanX;
    const lastDate = new Date(series[series.length - 1]?.date ?? new Date().toISOString());
    const result: Array<{ date: string; revenueCents: number }> = [];
    for (let i = 1; i <= 7; i += 1) {
      const date = new Date(lastDate);
      date.setUTCDate(date.getUTCDate() + i);
      result.push({
        date: date.toISOString().slice(0, 10),
        revenueCents: Math.max(0, Math.round(intercept + slope * (n - 1 + i))),
      });
    }
    return result;
  }
}
