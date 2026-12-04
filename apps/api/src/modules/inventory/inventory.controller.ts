import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { InventoryService } from './inventory.service';
import { AdjustStockDto, InventoryQueryDto } from './inventory.dto';

@ApiTags('inventory')
@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Public()
  @Get('inventory/availability/:variantId')
  availability(@Param('variantId', new ParseUUIDPipe()) variantId: string): Promise<unknown> {
    return this.inventory.availability(variantId);
  }

  @ApiBearerAuth()
  @Get('admin/inventory')
  @RequirePermissions('inventory:read')
  list(@Query() query: InventoryQueryDto): Promise<unknown> {
    return this.inventory.list(query);
  }

  @ApiBearerAuth()
  @Get('admin/inventory/alerts')
  @RequirePermissions('inventory:read')
  alerts(): Promise<unknown> {
    return this.inventory.alerts();
  }

  @ApiBearerAuth()
  @Post('admin/inventory/scan')
  @RequirePermissions('inventory:write')
  scan(): Promise<{ ok: true }> {
    return this.inventory.scanLowStock();
  }

  @ApiBearerAuth()
  @Patch('admin/inventory/:variantId')
  @RequirePermissions('inventory:write')
  adjust(
    @Param('variantId', new ParseUUIDPipe()) variantId: string,
    @Body() dto: AdjustStockDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.inventory.adjust(variantId, dto, user.id);
  }
}
