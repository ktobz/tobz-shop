import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators';
import { AnalyticsService } from './analytics.service';

@ApiTags('admin/analytics')
@ApiBearerAuth()
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @RequirePermissions('analytics:read')
  overview(@Query('range') range?: string, @Query('days') days?: string): Promise<Record<string, unknown>> {
    const parsed = Number.parseInt((range ?? days ?? '30').replace(/\D/g, ''), 10);
    return this.analytics.overview(Number.isFinite(parsed) && parsed > 0 ? parsed : 30);
  }
}
