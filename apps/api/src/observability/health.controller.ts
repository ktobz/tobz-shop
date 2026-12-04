import { Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Public } from '../common/decorators';
import { RedisService } from '../redis/redis.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  async health(): Promise<Record<string, unknown>> {
    const checks = await this.runChecks();
    const healthy = checks.every((check) => check.status === 'up');
    return {
      status: healthy ? 'ok' : 'degraded',
      service: 'tobzshop-api',
      version: process.env.npm_package_version ?? '1.0.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks,
    };
  }

  @Public()
  @Get('live')
  live(): Record<string, unknown> {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Public()
  @Get('ready')
  async ready(): Promise<Record<string, unknown>> {
    const checks = await this.runChecks();
    const ready = checks.every((check) => check.status === 'up');
    return { status: ready ? 'ready' : 'not_ready', checks };
  }

  private async runChecks(): Promise<Array<{ name: string; status: 'up' | 'down'; latencyMs?: number; error?: string }>> {
    const checks: Array<{ name: string; status: 'up' | 'down'; latencyMs?: number; error?: string }> = [];

    const dbStart = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      checks.push({ name: 'postgres', status: 'up', latencyMs: Date.now() - dbStart });
    } catch (error) {
      checks.push({ name: 'postgres', status: 'down', error: (error as Error).message });
    }

    const redisStart = Date.now();
    const redisOk = await this.redis.ping();
    checks.push({
      name: 'redis',
      status: redisOk ? 'up' : 'down',
      latencyMs: Date.now() - redisStart,
    });

    return checks;
  }
}
