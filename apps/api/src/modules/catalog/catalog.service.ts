import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  Category,
  Inventory,
  Product,
  ProductImage,
  Review,
  User,
  Variant,
} from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { RedisService } from '../../redis/redis.service';
import { JobsService } from '../../queues/jobs.service';
import { Paginated, paginate } from '../../common/pagination';
import { randomToken, sha256, slugify } from '../../common/utils';
import {
  BulkUpdateDto,
  CreateCategoryDto,
  CreateProductDto,
  ProductQueryDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from './catalog.dto';
import {
  ProductCardView,
  ProductDetailView,
  buildProductCard,
  buildProductDetail,
  variantPrice,
} from './catalog.presenter';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE_TTL_SECONDS = 45;
const FACET_TTL_SECONDS = 300;

export interface ProductFacets {
  colors: Array<{ name: string; hex: string | null }>;
  sizes: string[];
  brands: string[];
  priceRange: { minCents: number; maxCents: number };
}

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Variant) private readonly variants: Repository<Variant>,
    @InjectRepository(Inventory) private readonly inventory: Repository<Inventory>,
    @InjectRepository(ProductImage) private readonly images: Repository<ProductImage>,
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    private readonly jobs: JobsService,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
  ) {}

  async list(
    query: ProductQueryDto,
  ): Promise<Paginated<ProductCardView> & { facets: ProductFacets }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const cacheKey = `catalog:list:${sha256(JSON.stringify({ ...query, page, limit }))}`;
    const cached = await this.redis.get<Paginated<ProductCardView> & { facets: ProductFacets }>(
      cacheKey,
    );
    if (cached) return cached;

    const qb = this.products
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.images', 'image')
      .where('product.status = :status', { status: 'active' });

    if (query.q) {
      qb.andWhere(
        '(product.title ILIKE :q OR product.description ILIKE :q OR product.brand ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    if (query.category) {
      const category = await this.categories.findOne({ where: { slug: query.category } });
      if (category) {
        const children = await this.categories.find({ where: { parentId: category.id } });
        const ids = [category.id, ...children.map((child) => child.id)];
        qb.andWhere('product.category_id IN (:...categoryIds)', { categoryIds: ids });
      } else {
        qb.andWhere('1 = 0');
      }
    }
    if (query.brand) qb.andWhere('product.brand = :brand', { brand: query.brand });
    if (query.minPrice !== undefined) qb.andWhere('product.priceCents >= :minPrice', { minPrice: query.minPrice });
    if (query.maxPrice !== undefined) qb.andWhere('product.priceCents <= :maxPrice', { maxPrice: query.maxPrice });
    if (query.rating !== undefined) qb.andWhere('product.ratingAvg >= :rating', { rating: query.rating });
    if (query.featured) qb.andWhere('product.isFeatured = true');
    if (query.onSale) qb.andWhere('product.compareAtPriceCents > product.priceCents');
    if (query.colors?.length) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM variants v WHERE v.product_id = product.id AND v.color IN (:...colors))',
        { colors: query.colors },
      );
    }
    if (query.sizes?.length) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM variants v WHERE v.product_id = product.id AND v.size IN (:...sizes))',
        { sizes: query.sizes },
      );
    }
    if (query.inStock) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM variants v JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = product.id AND i.quantity - i.reserved_quantity > 0)',
      );
    }

    const order: Record<string, 'ASC' | 'DESC'> = {
      newest: 'DESC',
      price_asc: 'ASC',
      price_desc: 'DESC',
      rating: 'DESC',
      popular: 'DESC',
      featured: 'DESC',
    };
    switch (query.sort) {
      case 'price_asc':
        qb.orderBy('product.priceCents', 'ASC');
        break;
      case 'price_desc':
        qb.orderBy('product.priceCents', 'DESC');
        break;
      case 'rating':
        qb.orderBy('product.ratingAvg', 'DESC').addOrderBy('product.ratingCount', 'DESC');
        break;
      case 'popular':
        qb.orderBy('product.soldCount', 'DESC');
        break;
      case 'newest':
        qb.orderBy('product.createdAt', 'DESC');
        break;
      default:
        qb.orderBy('product.isFeatured', 'DESC').addOrderBy('product.createdAt', order.featured);
    }

    qb.skip((page - 1) * limit).take(limit);
    const [products, total] = await qb.getManyAndCount();
    await this.attachVariants(products);

    const result = {
      ...paginate(products.map((product) => buildProductCard(product)), total, page, limit),
      facets: await this.facets(),
    };

    if (query.q) {
      const client = this.redis.getClient();
      void client.zincrby('tobz:search:queries', 1, query.q.toLowerCase()).catch(() => undefined);
      if (total === 0) {
        void client.zincrby('tobz:search:zero', 1, query.q.toLowerCase()).catch(() => undefined);
      }
    }

    await this.redis.set(cacheKey, result, CACHE_TTL_SECONDS);
    return result;
  }

  async getBySlugOrId(idOrSlug: string): Promise<ProductDetailView & Record<string, unknown>> {
    const isUuid = UUID_RE.test(idOrSlug);
    const cacheKey = `catalog:detail:${isUuid ? 'id' : 'slug'}:${idOrSlug}`;
    const cached = await this.redis.get<ProductDetailView & Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const product = await this.products.findOne({
      where: isUuid ? { id: idOrSlug } : { slug: idOrSlug },
      relations: {
        category: true,
        images: true,
        variants: { inventory: true },
      },
    });
    if (!product || product.status === 'archived') throw new NotFoundException('Product not found');

    const related = await this.relatedProducts(product);
    const reviews = await this.reviews.find({
      where: { productId: product.id, status: 'approved' },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      take: 12,
    });

    const detail = {
      ...buildProductDetail(product),
      reviews: reviews.map((review) => ({
        id: review.id,
        rating: review.rating,
        title: review.title,
        body: review.body,
        images: review.images,
        isVerified: review.isVerified,
        createdAt: review.createdAt,
        author:
          [review.user?.firstName, review.user?.lastName].filter(Boolean).join(' ') ||
          review.user?.email?.split('@')[0] ||
          'tobzshop customer',
      })),
      related,
    };
    await this.redis.set(cacheKey, detail, CACHE_TTL_SECONDS);
    return detail;
  }

  async getAdminById(id: string): Promise<ProductDetailView> {
    const product = await this.products.findOne({
      where: { id },
      relations: { category: true, images: true, variants: { inventory: true } },
    });
    if (!product) throw new NotFoundException('Product not found');
    return buildProductDetail(product);
  }

  private async relatedProducts(product: Product): Promise<ProductCardView[]> {
    if (!product.categoryId) return [];
    const rows = await this.products.find({
      where: { categoryId: product.categoryId, status: 'active' },
      relations: { category: true, images: true },
      order: { isFeatured: 'DESC', ratingAvg: 'DESC' },
      take: 9,
    });
    const filtered = rows.filter((row) => row.id !== product.id).slice(0, 8);
    await this.attachVariants(filtered);
    return filtered.map((row) => buildProductCard(row));
  }

  private async attachVariants(products: Product[]): Promise<void> {
    const ids = products.map((product) => product.id);
    if (!ids.length) return;
    const rows = await this.variants.find({
      where: { productId: In(ids) },
      relations: { inventory: true },
      order: { position: 'ASC' },
    });
    const byProduct = new Map<string, Variant[]>();
    for (const variant of rows) {
      const list = byProduct.get(variant.productId) ?? [];
      list.push(variant);
      byProduct.set(variant.productId, list);
    }
    for (const product of products) {
      product.variants = byProduct.get(product.id) ?? [];
    }
  }

  async facets(): Promise<ProductFacets> {
    const cached = await this.redis.get<ProductFacets>('catalog:facets');
    if (cached) return cached;

    const [colorRows, sizeRows, brandRows, priceRow] = await Promise.all([
      this.variants
        .createQueryBuilder('v')
        .innerJoin('v.product', 'p')
        .select('v.color', 'color')
        .addSelect('MIN(v.color_hex)', 'hex')
        .where('p.status = :status', { status: 'active' })
        .andWhere('v.color IS NOT NULL')
        .groupBy('v.color')
        .orderBy('v.color', 'ASC')
        .getRawMany<{ color: string; hex: string | null }>(),
      this.variants
        .createQueryBuilder('v')
        .innerJoin('v.product', 'p')
        .select('DISTINCT v.size', 'size')
        .where('p.status = :status', { status: 'active' })
        .andWhere('v.size IS NOT NULL')
        .orderBy('v.size', 'ASC')
        .getRawMany<{ size: string }>(),
      this.products
        .createQueryBuilder('p')
        .select('DISTINCT p.brand', 'brand')
        .where('p.status = :status', { status: 'active' })
        .andWhere('p.brand IS NOT NULL')
        .orderBy('p.brand', 'ASC')
        .getRawMany<{ brand: string }>(),
      this.products
        .createQueryBuilder('p')
        .select('MIN(p.price_cents)', 'min')
        .addSelect('MAX(p.price_cents)', 'max')
        .where('p.status = :status', { status: 'active' })
        .getRawOne<{ min: string | null; max: string | null }>(),
    ]);

    const facets: ProductFacets = {
      colors: colorRows.map((row) => ({ name: row.color, hex: row.hex })),
      sizes: sizeRows.map((row) => row.size),
      brands: brandRows.map((row) => row.brand),
      priceRange: {
        minCents: Number(priceRow?.min ?? 0),
        maxCents: Number(priceRow?.max ?? 0),
      },
    };
    await this.redis.set('catalog:facets', facets, FACET_TTL_SECONDS);
    return facets;
  }

  async listCategories(): Promise<Array<Record<string, unknown>>> {
    const cached = await this.redis.get<Array<Record<string, unknown>>>('catalog:categories');
    if (cached) return cached;

    const categories = await this.categories.find({
      where: { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
    const counts = await this.products
      .createQueryBuilder('p')
      .select('p.category_id', 'categoryId')
      .addSelect('COUNT(*)::int', 'count')
      .where('p.status = :status', { status: 'active' })
      .groupBy('p.category_id')
      .getRawMany<{ categoryId: string; count: number }>();
    const countMap = new Map(counts.map((row) => [row.categoryId, Number(row.count)]));
    const result = categories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      parentId: category.parentId,
      imageUrl: category.imageUrl,
      icon: category.icon,
      accentColor: category.accentColor,
      isFeatured: category.isFeatured,
      sortOrder: category.sortOrder,
      productCount: countMap.get(category.id) ?? 0,
    }));
    await this.redis.set('catalog:categories', result, FACET_TTL_SECONDS);
    return result;
  }

  async searchSuggestions(q: string): Promise<Record<string, unknown>> {
    const term = q.trim();
    if (!term) return { products: [], categories: [], popular: await this.popularSearches() };
    const [products, categories] = await Promise.all([
      this.products
        .createQueryBuilder('product')
        .leftJoinAndSelect('product.images', 'image')
        .where('product.status = :status', { status: 'active' })
        .andWhere('(product.title ILIKE :q OR product.brand ILIKE :q)', { q: `%${term}%` })
        .orderBy('product.soldCount', 'DESC')
        .take(6)
        .getMany(),
      this.categories
        .createQueryBuilder('category')
        .where('category.isActive = true')
        .andWhere('category.name ILIKE :q', { q: `%${term}%` })
        .take(4)
        .getMany(),
    ]);
    return {
      products: products.map((product) => ({
        id: product.id,
        slug: product.slug,
        title: product.title,
        priceCents: product.priceCents,
        currency: product.currency,
        image: product.images?.[0]?.url ?? null,
      })),
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
      })),
      popular: await this.popularSearches(),
    };
  }

  async popularSearches(): Promise<string[]> {
    try {
      return await this.redis.getClient().zrevrange('tobz:search:queries', 0, 7);
    } catch {
      return [];
    }
  }

  async createProduct(dto: CreateProductDto, actorId: string): Promise<ProductDetailView> {
    const slug = await this.uniqueSlug(dto.slug ?? dto.title);
    const skuFallback = `TBZ-${randomToken(4).toUpperCase()}`;
    const variantInputs = dto.variants?.length
      ? dto.variants
      : [
          {
            sku: skuFallback,
            title: 'Default',
            quantity: 0,
            lowStockThreshold: 5,
            position: 0,
            isActive: true,
          },
        ];

    const productId = await this.dataSource.transaction(async (manager) => {
      const product = manager.create(Product, {
        slug,
        title: dto.title,
        description: dto.description ?? '',
        brand: dto.brand ?? null,
        categoryId: dto.categoryId ?? null,
        status: dto.status ?? 'draft',
        priceCents: dto.priceCents,
        compareAtPriceCents: dto.compareAtPriceCents ?? null,
        currency: (dto.currency ?? 'USD').toUpperCase(),
        costCents: dto.costCents ?? null,
        isFeatured: dto.isFeatured ?? false,
        tags: dto.tags ?? [],
        metaTitle: dto.metaTitle ?? null,
        metaDescription: dto.metaDescription ?? null,
      });
      product.images = (dto.images ?? []).map((image, index) =>
        manager.create(ProductImage, {
          url: image.url,
          alt: image.alt ?? dto.title,
          sortOrder: image.sortOrder ?? index,
          isPrimary: image.isPrimary ?? index === 0,
        }),
      );
      product.variants = variantInputs.map((variant, index) =>
        manager.create(Variant, {
          sku: variant.sku,
          title: variant.title ?? this.variantTitle(variant.color, variant.size),
          color: variant.color ?? null,
          colorHex: variant.colorHex ?? null,
          size: variant.size ?? null,
          priceCents: variant.priceCents ?? null,
          compareAtPriceCents: variant.compareAtPriceCents ?? null,
          weightGrams: variant.weightGrams ?? 0,
          position: variant.position ?? index,
          isActive: variant.isActive ?? true,
        }),
      );

      const saved = await manager.save(Product, product);
      const quantityBySku = new Map(variantInputs.map((variant) => [variant.sku, variant]));
      for (const variant of saved.variants) {
        const input = quantityBySku.get(variant.sku);
        await manager.save(
          manager.create(Inventory, {
            variantId: variant.id,
            quantity: input?.quantity ?? 0,
            lowStockThreshold: input?.lowStockThreshold ?? 5,
          }),
        );
      }
      return saved.id;
    });

    await this.invalidate(slug);
    await this.jobs.indexProduct(productId);
    await this.audit.record({
      action: 'product.create',
      entityType: 'product',
      entityId: productId,
      actorId,
      after: { title: dto.title, slug, priceCents: dto.priceCents },
    });
    this.activity.record({
      type: 'system',
      title: 'Product created',
      description: `${dto.title} added to the catalog`,
      severity: 'success',
      data: { productId },
    });
    return this.getAdminById(productId);
  }

  async updateProduct(id: string, dto: UpdateProductDto, actorId: string): Promise<ProductDetailView> {
    const product = await this.products.findOne({
      where: { id },
      relations: { images: true, variants: { inventory: true } },
    });
    if (!product) throw new NotFoundException('Product not found');
    const before = {
      title: product.title,
      priceCents: product.priceCents,
      compareAtPriceCents: product.compareAtPriceCents,
      status: product.status,
      isFeatured: product.isFeatured,
      categoryId: product.categoryId,
    };

    if (dto.slug && dto.slug !== product.slug) product.slug = await this.uniqueSlug(dto.slug, id);
    if (dto.title !== undefined) product.title = dto.title;
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.brand !== undefined) product.brand = dto.brand || null;
    if (dto.categoryId !== undefined) product.categoryId = dto.categoryId ?? null;
    if (dto.status !== undefined) product.status = dto.status;
    if (dto.priceCents !== undefined) product.priceCents = dto.priceCents;
    if (dto.compareAtPriceCents !== undefined) {
      product.compareAtPriceCents = dto.compareAtPriceCents === 0 ? null : dto.compareAtPriceCents;
    }
    if (dto.currency !== undefined) product.currency = dto.currency.toUpperCase();
    if (dto.costCents !== undefined) product.costCents = dto.costCents;
    if (dto.isFeatured !== undefined) product.isFeatured = dto.isFeatured;
    if (dto.tags !== undefined) product.tags = dto.tags;
    if (dto.metaTitle !== undefined) product.metaTitle = dto.metaTitle || null;
    if (dto.metaDescription !== undefined) product.metaDescription = dto.metaDescription || null;

    await this.dataSource.transaction(async (manager) => {
      if (dto.images) {
        await manager.delete(ProductImage, { productId: id });
        product.images = dto.images.map((image, index) =>
          manager.create(ProductImage, {
            url: image.url,
            alt: image.alt ?? product.title,
            sortOrder: image.sortOrder ?? index,
            isPrimary: image.isPrimary ?? index === 0,
          }),
        );
      }

      if (dto.variants) {
        for (const input of dto.variants) {
          let variant = product.variants.find((row) => row.sku === input.sku);
          if (!variant) {
            variant = manager.create(Variant, { productId: product.id, sku: input.sku });
            product.variants.push(variant);
          }
          Object.assign(variant, {
            title: input.title ?? this.variantTitle(input.color, input.size),
            color: input.color ?? variant.color ?? null,
            colorHex: input.colorHex ?? variant.colorHex ?? null,
            size: input.size ?? variant.size ?? null,
            priceCents: input.priceCents ?? variant.priceCents ?? null,
            compareAtPriceCents: input.compareAtPriceCents ?? variant.compareAtPriceCents ?? null,
            weightGrams: input.weightGrams ?? variant.weightGrams,
            position: input.position ?? variant.position,
            isActive: input.isActive ?? variant.isActive,
          });
        }
      }

      const saved = await manager.save(Product, product);

      if (dto.variants) {
        for (const input of dto.variants) {
          const variant = saved.variants.find((row) => row.sku === input.sku);
          if (!variant) continue;
          let inventory = await manager.findOne(Inventory, { where: { variantId: variant.id } });
          if (!inventory) {
            inventory = manager.create(Inventory, { variantId: variant.id, quantity: 0 });
          }
          if (input.quantity !== undefined) inventory.quantity = input.quantity;
          if (input.lowStockThreshold !== undefined) inventory.lowStockThreshold = input.lowStockThreshold;
          await manager.save(Inventory, inventory);
        }
      }
    });

    await this.invalidate(product.slug);
    await this.jobs.indexProduct(product.id);
    await this.audit.record({
      action: 'product.update',
      entityType: 'product',
      entityId: product.id,
      actorId,
      before,
      after: {
        title: product.title,
        priceCents: product.priceCents,
        compareAtPriceCents: product.compareAtPriceCents,
        status: product.status,
        isFeatured: product.isFeatured,
        categoryId: product.categoryId,
      },
    });
    return this.getAdminById(product.id);
  }

  async deleteProduct(id: string, actorId: string): Promise<{ ok: true }> {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    await this.products.remove(product);
    await this.invalidate(product.slug);
    await this.redis.del(`tobz:search:product:${id}`);
    await this.audit.record({
      action: 'product.delete',
      entityType: 'product',
      entityId: id,
      actorId,
      before: { title: product.title, slug: product.slug, priceCents: product.priceCents },
    });
    return { ok: true };
  }

  async bulkUpdate(dto: BulkUpdateDto, actorId: string): Promise<Record<string, unknown>> {
    if (!dto.items.length) throw new BadRequestException('No items supplied');
    const products = await this.products.find({ where: { id: In(dto.items.map((item) => item.id)) } });
    const byId = new Map(products.map((product) => [product.id, product]));

    const rows = dto.items.map((item) => {
      const product = byId.get(item.id);
      if (!product) return { id: item.id, missing: true };
      return {
        id: product.id,
        title: product.title,
        before: {
          priceCents: product.priceCents,
          compareAtPriceCents: product.compareAtPriceCents,
          status: product.status,
        },
        after: {
          priceCents: item.priceCents ?? product.priceCents,
          compareAtPriceCents:
            item.compareAtPriceCents === 0
              ? null
              : (item.compareAtPriceCents ?? product.compareAtPriceCents),
          status: item.status ?? product.status,
        },
      };
    });

    if (dto.mode !== 'apply') {
      return { mode: 'preview', changes: rows };
    }

    for (const row of rows) {
      if (!row.after || !row.id) continue;
      const product = byId.get(row.id);
      if (!product) continue;
      product.priceCents = row.after.priceCents;
      product.compareAtPriceCents = row.after.compareAtPriceCents;
      product.status = row.after.status;
      await this.products.save(product);
    }

    await this.invalidate();
    for (const product of products) await this.jobs.indexProduct(product.id);

    const audit = await this.audit.record({
      action: 'product.update',
      entityType: 'product_bulk',
      entityId: null,
      actorId,
      before: { items: rows.filter((row) => !row.missing).map((row) => ({ id: row.id, ...row.before })) },
      after: { items: rows.filter((row) => !row.missing).map((row) => ({ id: row.id, ...row.after })) },
    });
    this.activity.record({
      type: 'system',
      title: 'Bulk price update',
      description: `${rows.filter((row) => !row.missing).length} products updated`,
      severity: 'info',
      data: { auditId: audit.id },
    });
    return { mode: 'applied', auditId: audit.id, changes: rows };
  }

  async undoBulk(auditId: string, actorId: string): Promise<Record<string, unknown>> {
    const audit = await this.audit.findById(auditId);
    if (audit.entityType !== 'product_bulk' || !audit.before) {
      throw new BadRequestException('Audit entry is not an undoable bulk update');
    }
    const items = (audit.before as { items?: Array<{ id: string; priceCents: number; compareAtPriceCents: number | null; status: string }> }).items ?? [];
    const products = await this.products.find({ where: { id: In(items.map((item) => item.id)) } });
    const byId = new Map(products.map((product) => [product.id, product]));
    for (const item of items) {
      const product = byId.get(item.id);
      if (!product) continue;
      product.priceCents = item.priceCents;
      product.compareAtPriceCents = item.compareAtPriceCents;
      product.status = item.status as Product['status'];
      await this.products.save(product);
    }
    await this.invalidate();
    await this.audit.record({
      action: 'product.update',
      entityType: 'product_bulk',
      entityId: auditId,
      actorId,
      after: { undoOf: auditId, items },
    });
    return { ok: true, restored: items.length };
  }

  async createCategory(dto: CreateCategoryDto, actorId: string): Promise<Category> {
    const slug = slugify(dto.slug ?? dto.name);
    const existing = await this.categories.findOne({ where: { slug } });
    if (existing) throw new ConflictException('Category slug already exists');
    const category = await this.categories.save(
      this.categories.create({
        ...dto,
        slug,
        description: dto.description ?? null,
        parentId: dto.parentId ?? null,
        imageUrl: dto.imageUrl ?? null,
        icon: dto.icon ?? null,
        accentColor: dto.accentColor ?? null,
        isFeatured: dto.isFeatured ?? false,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      }),
    );
    await this.invalidate();
    await this.audit.record({
      action: 'product.create',
      entityType: 'category',
      entityId: category.id,
      actorId,
      after: { name: category.name, slug: category.slug },
    });
    return category;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto, actorId: string): Promise<Category> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Category not found');
    if (dto.slug && dto.slug !== category.slug) {
      const slug = slugify(dto.slug);
      const existing = await this.categories.findOne({ where: { slug } });
      if (existing && existing.id !== id) throw new ConflictException('Category slug already exists');
      category.slug = slug;
    }
    Object.assign(category, {
      name: dto.name ?? category.name,
      description: dto.description ?? category.description,
      parentId: dto.parentId ?? category.parentId,
      imageUrl: dto.imageUrl ?? category.imageUrl,
      icon: dto.icon ?? category.icon,
      accentColor: dto.accentColor ?? category.accentColor,
      isFeatured: dto.isFeatured ?? category.isFeatured,
      sortOrder: dto.sortOrder ?? category.sortOrder,
      isActive: dto.isActive ?? category.isActive,
    });
    await this.categories.save(category);
    await this.invalidate();
    await this.audit.record({
      action: 'product.update',
      entityType: 'category',
      entityId: id,
      actorId,
      after: { name: category.name, slug: category.slug },
    });
    return category;
  }

  async deleteCategory(id: string, actorId: string): Promise<{ ok: true }> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Category not found');
    await this.categories.remove(category);
    await this.invalidate();
    await this.audit.record({
      action: 'product.delete',
      entityType: 'category',
      entityId: id,
      actorId,
      before: { name: category.name, slug: category.slug },
    });
    return { ok: true };
  }

  async adminList(query: ProductQueryDto): Promise<Paginated<ProductCardView>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const qb = this.products
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.images', 'image')
      .orderBy('product.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.q) {
      qb.andWhere('(product.title ILIKE :q OR product.slug ILIKE :q)', { q: `%${query.q}%` });
    }
    const [products, total] = await qb.getManyAndCount();
    await this.attachVariants(products);
    return paginate(products.map((product) => buildProductCard(product)), total, page, limit);
  }

  async priceOfVariant(variantId: string): Promise<number> {
    const variant = await this.variants.findOne({
      where: { id: variantId },
      relations: { product: true },
    });
    if (!variant) throw new NotFoundException('Variant not found');
    return variantPrice(variant.product, variant);
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    const root = slugify(base) || `product-${randomToken(3)}`;
    let slug = root;
    let suffix = 2;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const existing = await this.products.findOne({ where: { slug } });
      if (!existing || existing.id === excludeId) return slug;
      slug = `${root}-${suffix++}`;
    }
  }

  private variantTitle(color?: string, size?: string): string {
    return [color, size].filter(Boolean).join(' / ') || 'Default';
  }

  private async invalidate(slug?: string): Promise<void> {
    await this.redis.delByPattern('catalog:*');
    if (slug) await this.redis.del(`catalog:detail:slug:${slug}`);
  }
}
