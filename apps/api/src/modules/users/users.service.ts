import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  Address,
  Order,
  OrderItem,
  Payment,
  RefreshToken,
  Review,
  Role,
  User,
  Wishlist,
} from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { RoleKey } from '../../common/enums';
import { paginate } from '../../common/pagination';
import { sha256 } from '../../common/utils';
import { AddressDto, AdminUpdateUserDto, AdminUserQueryDto, UpdateProfileDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Address) private readonly addresses: Repository<Address>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderItem) private readonly orderItems: Repository<OrderItem>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(Wishlist) private readonly wishlists: Repository<Wishlist>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
  ) {}

  async profile(userId: string): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId }, relations: { roles: true } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<User> {
    const user = await this.profile(userId);
    const before = { firstName: user.firstName, lastName: user.lastName, phone: user.phone };
    Object.assign(user, {
      firstName: dto.firstName ?? user.firstName,
      lastName: dto.lastName ?? user.lastName,
      phone: dto.phone ?? user.phone,
      avatarUrl: dto.avatarUrl ?? user.avatarUrl,
    });
    await this.users.save(user);
    await this.audit.record({
      action: 'user.update',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      actorEmail: user.email,
      before,
      after: { firstName: user.firstName, lastName: user.lastName, phone: user.phone },
    });
    return user;
  }

  async listAddresses(userId: string): Promise<Address[]> {
    return this.addresses.find({ where: { userId }, order: { isDefaultShipping: 'DESC', createdAt: 'DESC' } });
  }

  async createAddress(userId: string, dto: AddressDto): Promise<Address> {
    if (dto.isDefaultShipping) {
      await this.addresses.update({ userId, isDefaultShipping: true }, { isDefaultShipping: false });
    }
    if (dto.isDefaultBilling) {
      await this.addresses.update({ userId, isDefaultBilling: true }, { isDefaultBilling: false });
    }
    return this.addresses.save(this.addresses.create({ ...dto, userId }));
  }

  async updateAddress(userId: string, addressId: string, dto: Partial<AddressDto>): Promise<Address> {
    const address = await this.addresses.findOne({ where: { id: addressId, userId } });
    if (!address) throw new NotFoundException('Address not found');
    if (dto.isDefaultShipping) {
      await this.addresses.update({ userId, isDefaultShipping: true }, { isDefaultShipping: false });
    }
    if (dto.isDefaultBilling) {
      await this.addresses.update({ userId, isDefaultBilling: true }, { isDefaultBilling: false });
    }
    Object.assign(address, dto);
    return this.addresses.save(address);
  }

  async deleteAddress(userId: string, addressId: string): Promise<{ ok: true }> {
    const address = await this.addresses.findOne({ where: { id: addressId, userId } });
    if (!address) throw new NotFoundException('Address not found');
    await this.addresses.remove(address);
    return { ok: true };
  }

  async exportData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.profile(userId);
    const [addresses, orders, reviews, wishlists] = await Promise.all([
      this.listAddresses(userId),
      this.orders.find({ where: { userId }, relations: { items: true }, order: { createdAt: 'DESC' } }),
      this.reviews.find({ where: { userId } }),
      this.wishlists.find({ where: { userId } }),
    ]);
    const payments = orders.length
      ? await this.payments.find({ where: orders.map((order) => ({ orderId: order.id })) })
      : [];
    await this.audit.record({
      action: 'user.export',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      actorEmail: user.email,
    });
    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        createdAt: user.createdAt,
        emailVerified: Boolean(user.emailVerifiedAt),
      },
      addresses,
      orders,
      payments,
      reviews,
      wishlists,
    };
  }

  async deleteAccount(userId: string): Promise<{ ok: true }> {
    const user = await this.profile(userId);
    const anonymizedEmail = `deleted+${user.id}@deleted.tobzshop`;
    await this.dataSource.transaction(async (manager) => {
      await manager.update(RefreshToken, { userId, revokedAt: IsNull() }, { revokedAt: new Date() });
      await manager.delete(Address, { userId });
      await manager.delete(Wishlist, { userId });
      await manager.delete(Review, { userId });
      await manager.update(Order, { userId }, { userId: null, email: anonymizedEmail });
      await manager.update(
        User,
        { id: userId },
        {
          email: anonymizedEmail,
          passwordHash: null,
          googleId: null,
          firstName: null,
          lastName: null,
          phone: null,
          avatarUrl: null,
          status: 'deleted',
        },
      );
    });
    await this.audit.record({
      action: 'user.delete',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
      actorEmail: user.email,
      before: { email: user.email },
      after: { email: anonymizedEmail, status: 'deleted' },
    });
    this.activity.record({
      type: 'system',
      title: 'GDPR account deletion',
      description: `Customer ${user.id.slice(0, 8)} requested account deletion`,
      severity: 'warning',
      data: { userId },
    });
    return { ok: true };
  }

  async adminList(query: AdminUserQueryDto): Promise<unknown> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const qb = this.users
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.search) {
      qb.andWhere('(user.email ILIKE :search OR user.firstName ILIKE :search OR user.lastName ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }
    if (query.status) qb.andWhere('user.status = :status', { status: query.status });
    if (query.role) qb.andWhere('role.key = :role', { role: query.role });

    const [items, total] = await qb.getManyAndCount();
    return paginate(
      items.map((user) => ({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        status: user.status,
        roles: (user.roles ?? []).map((role) => role.key),
        emailVerified: Boolean(user.emailVerifiedAt),
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
      })),
      total,
      page,
      limit,
    );
  }

  async adminUpdate(userId: string, dto: AdminUpdateUserDto, actorId: string): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId }, relations: { roles: true } });
    if (!user) throw new NotFoundException('User not found');
    const before = { status: user.status, roles: (user.roles ?? []).map((role) => role.key) };

    if (dto.status) user.status = dto.status;
    if (dto.roles?.length) {
      const roles = await this.roles.find({ where: dto.roles.map((key) => ({ key })) });
      if (roles.length !== dto.roles.length) throw new BadRequestException('Unknown role');
      user.roles = roles as Role[];
    }
    await this.users.save(user);
    await this.audit.record({
      action: 'user.update',
      entityType: 'user',
      entityId: user.id,
      actorId,
      before,
      after: { status: user.status, roles: (user.roles ?? []).map((role) => role.key) },
    });
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email: email.toLowerCase() } });
  }

  hashToken(token: string): string {
    return sha256(token);
  }
}
