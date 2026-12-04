import { Injectable } from '@nestjs/common';

interface RouteMetric {
  count: number;
  errors: number;
  totalMs: number;
  maxMs: number;
}

@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private readonly routes = new Map<string, RouteMetric>();

  observe(route: string, method: string, status: number, durationMs: number): void {
    const key = `${method} ${route}`;
    const metric = this.routes.get(key) ?? { count: 0, errors: 0, totalMs: 0, maxMs: 0 };
    metric.count += 1;
    metric.totalMs += durationMs;
    metric.maxMs = Math.max(metric.maxMs, durationMs);
    if (status >= 500) metric.errors += 1;
    this.routes.set(key, metric);
  }

  snapshot(): Record<string, unknown> {
    const routes = [...this.routes.entries()].map(([route, metric]) => ({
      route,
      count: metric.count,
      errors: metric.errors,
      errorRate: metric.count ? metric.errors / metric.count : 0,
      avgMs: metric.count ? Math.round(metric.totalMs / metric.count) : 0,
      maxMs: metric.maxMs,
    }));
    return {
      uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      routes: routes.sort((a, b) => b.count - a.count),
      totals: {
        requests: routes.reduce((sum, route) => sum + route.count, 0),
        errors: routes.reduce((sum, route) => sum + route.errors, 0),
      },
    };
  }

  prometheus(): string {
    const lines: string[] = [
      '# HELP tobzshop_http_requests_total Total HTTP requests',
      '# TYPE tobzshop_http_requests_total counter',
    ];
    for (const [route, metric] of this.routes) {
      const label = route.replace(/"/g, "'");
      lines.push(`tobzshop_http_requests_total{route="${label}"} ${metric.count}`);
      lines.push(`tobzshop_http_errors_total{route="${label}"} ${metric.errors}`);
      lines.push(`tobzshop_http_duration_ms_avg{route="${label}"} ${metric.count ? Math.round(metric.totalMs / metric.count) : 0}`);
    }
    return `${lines.join('\n')}\n`;
  }
}
