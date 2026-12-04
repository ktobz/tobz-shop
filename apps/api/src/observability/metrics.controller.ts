import { Controller, Get, Header, Headers, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../common/decorators';
import { MetricsService } from './metrics.service';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  snapshot(@Headers('x-metrics-token') token?: string): Record<string, unknown> {
    this.assertToken(token);
    return this.metrics.snapshot();
  }

  @Public()
  @Get('prometheus')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  prometheus(@Headers('x-metrics-token') token?: string): string {
    this.assertToken(token);
    return this.metrics.prometheus();
  }

  private assertToken(token?: string): void {
    const expected = this.config.get<string>('metricsToken');
    if (expected && token !== expected) throw new UnauthorizedException('Invalid metrics token');
  }
}
