import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { CatalogService } from './catalog.service';
import {
  BulkUpdateDto,
  CreateCategoryDto,
  CreateProductDto,
  ProductQueryDto,
  SearchSuggestionQueryDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from './catalog.dto';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Public()
  @Get('products')
  list(@Query() query: ProductQueryDto): Promise<unknown> {
    return this.catalog.list(query);
  }

  @Public()
  @Get('products/:slug')
  detail(@Param('slug') slug: string): Promise<unknown> {
    return this.catalog.getBySlugOrId(slug);
  }

  @Public()
  @Get('categories')
  categories(): Promise<unknown> {
    return this.catalog.listCategories();
  }

  @Public()
  @Get('search/suggestions')
  suggestions(@Query() query: SearchSuggestionQueryDto): Promise<unknown> {
    return this.catalog.searchSuggestions(query.q);
  }

  @Public()
  @Get('search/popular')
  async popular(): Promise<{ popular: string[] }> {
    return { popular: await this.catalog.popularSearches() };
  }
}

@ApiTags('admin/catalog')
@ApiBearerAuth()
@Controller('admin/products')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @RequirePermissions('catalog:read')
  list(@Query() query: ProductQueryDto): Promise<unknown> {
    return this.catalog.adminList(query);
  }

  @Post('bulk')
  @RequirePermissions('catalog:write')
  bulk(@Body() dto: BulkUpdateDto, @CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.catalog.bulkUpdate(dto, user.id);
  }

  @Post('bulk/:auditId/undo')
  @RequirePermissions('catalog:write')
  undo(
    @Param('auditId', new ParseUUIDPipe()) auditId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<Record<string, unknown>> {
    return this.catalog.undoBulk(auditId, user.id);
  }

  @Get(':id')
  @RequirePermissions('catalog:read')
  detail(@Param('id', new ParseUUIDPipe()) id: string): Promise<unknown> {
    return this.catalog.getAdminById(id);
  }

  @Post()
  @RequirePermissions('catalog:write')
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser): Promise<unknown> {
    return this.catalog.createProduct(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('catalog:write')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.catalog.updateProduct(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('catalog:write')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: true }> {
    return this.catalog.deleteProduct(id, user.id);
  }
}

@ApiTags('admin/categories')
@ApiBearerAuth()
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly catalog: CatalogService) {}

  @Post()
  @RequirePermissions('catalog:write')
  create(@Body() dto: CreateCategoryDto, @CurrentUser() user: AuthUser): Promise<unknown> {
    return this.catalog.createCategory(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('catalog:write')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.catalog.updateCategory(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('catalog:write')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: true }> {
    return this.catalog.deleteCategory(id, user.id);
  }
}
