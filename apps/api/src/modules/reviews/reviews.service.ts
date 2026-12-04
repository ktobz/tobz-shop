import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order, Product, Review, User } from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { paginate } from '../../common/pagination';
import {
  AdminReviewQueryDto,
  CreateReviewDto,
  ReviewQueryDto,
} from './reviews.dto';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly audit: AuditService,
  ) {}

  async listForProduct(productId: string, query: ReviewQueryDto): Promise<Record<string, unknown>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Record<string, unknown> = { productId, status: 'approved' };
    if (query.rating) where.rating = query.rating;
    const [reviews, total] = await this.reviews.findAndCount({
      where,
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const breakdownRows = await this.reviews
      .createQueryBuilder('review')
      .select('review.rating', 'rating')
      .addSelect('COUNT(*)::int', 'count')
      .where('review.product_id = :productId AND review.status = :status', {
        productId,
        status: 'approved',
      })
      .groupBy('review.rating')
      .getRawMany<{ rating: number; count: number }>();
    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of breakdownRows) breakdown[Number(row.rating)] = Number(row.count);

    return {
      ...paginate(
        reviews.map((review) => this.serialize(review)),
        total,
        page,
        limit,
      ),
      summary: {
        total,
        breakdown,
        average: total
          ? Object.entries(breakdown).reduce((sum, [star, count]) => sum + Number(star) * count, 0) / total
          : 0,
      },
    };
  }

  async create(userId: string, productId: string, dto: CreateReviewDto): Promise<Review> {
    const product = await this.products.findOne({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');

    const existing = await this.reviews.findOne({ where: { productId, userId } });
    if (existing) throw new BadRequestException('You have already reviewed this product');

    let orderId: string | null = null;
    let isVerified = false;
    if (dto.orderNumber) {
      const order = await this.orders.findOne({
        where: { orderNumber: dto.orderNumber, userId },
        relations: { items: true },
      });
      if (order && order.items.some((item) => item.productId === productId)) {
        orderId = order.id;
        isVerified = true;
      }
    }

    const review = await this.reviews.save(
      this.reviews.create({
        productId,
        userId,
        orderId,
        rating: dto.rating,
        title: dto.title ?? null,
        body: dto.body,
        images: dto.images ?? [],
        isVerified,
        status: 'pending',
      }),
    );
    return review;
  }

  async adminList(query: AdminReviewQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.rating) where.rating = query.rating;
    const [reviews, total] = await this.reviews.findAndCount({
      where,
      relations: { user: true, product: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(
      reviews.map((review) => ({
        ...this.serialize(review),
        status: review.status,
        product: review.product
          ? { id: review.product.id, title: review.product.title, slug: review.product.slug }
          : null,
      })),
      total,
      page,
      limit,
    );
  }

  async moderate(id: string, status: 'pending' | 'approved' | 'rejected', actorId: string): Promise<Review> {
    const review = await this.reviews.findOne({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');
    const before = { status: review.status };
    review.status = status;
    await this.reviews.save(review);
    await this.recomputeProductRating(review.productId);
    await this.audit.record({
      action: 'review.moderate',
      entityType: 'review',
      entityId: id,
      actorId,
      before,
      after: { status },
    });
    return review;
  }

  private async recomputeProductRating(productId: string): Promise<void> {
    const raw = await this.reviews
      .createQueryBuilder('review')
      .select('AVG(review.rating)', 'avg')
      .addSelect('COUNT(*)::int', 'count')
      .where('review.product_id = :productId AND review.status = :status', {
        productId,
        status: 'approved',
      })
      .getRawOne<{ avg: string | null; count: number }>();
    await this.products.update(
      { id: productId },
      {
        ratingAvg: Number(raw?.avg ?? 0) || 0,
        ratingCount: Number(raw?.count ?? 0),
      },
    );
  }

  private serialize(review: Review): Record<string, unknown> {
    const user = review.user as User | undefined;
    return {
      id: review.id,
      rating: review.rating,
      title: review.title,
      body: review.body,
      images: review.images,
      isVerified: review.isVerified,
      createdAt: review.createdAt,
      author:
        [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
        user?.email?.split('@')[0] ||
        'tobzshop customer',
    };
  }
}
