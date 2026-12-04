import { Body, Controller, Delete, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/decorators';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @RequirePermissions('analytics:read')
  overview(): Promise<Record<string, unknown>> {
    return this.admin.overview();
  }

  @Get('activity')
  @RequirePermissions('analytics:read')
  activity(@Query('limit') limit?: string): Promise<unknown> {
    return this.admin.recentActivity(Number.parseInt(limit ?? '50', 10) || 50);
  }

  @Get('queues')
  @RequirePermissions('settings:write')
  queues(): Promise<unknown> {
    return this.admin.queues();
  }

  @Get('views')
  views(@CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.admin.getViews(user.id);
  }

  @Put('views/:name')
  saveView(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
    @Body() filters: Record<string, unknown>,
  ): Promise<{ ok: true }> {
    return this.admin.saveView(user.id, name, filters);
  }

  @Delete('views/:name')
  deleteView(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
  ): Promise<{ ok: true }> {
    return this.admin.deleteView(user.id, name);
  }
}
