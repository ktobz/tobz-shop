import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { AuditLog } from '../database/entities';
import { AuditAction } from '../common/enums';

export interface AuditContext {
  actorId?: string | null;
  actorEmail?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AuditEntry extends AuditContext {
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  async record(entry: AuditEntry): Promise<AuditLog> {
    const log = this.auditRepository.create({
      actorId: entry.actorId ?? null,
      actorEmail: entry.actorEmail ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      ip: entry.ip ?? null,
      userAgent: entry.userAgent ?? null,
      requestId: entry.requestId ?? null,
    });
    return this.auditRepository.save(log);
  }

  async list(options: {
    page: number;
    limit: number;
    action?: string;
    entityType?: string;
    entityId?: string;
    actorId?: string;
    from?: Date;
    to?: Date;
  }): Promise<{ items: AuditLog[]; total: number; page: number; limit: number }> {
    const where: Record<string, unknown> = {};
    if (options.action) where.action = options.action;
    if (options.entityType) where.entityType = options.entityType;
    if (options.entityId) where.entityId = options.entityId;
    if (options.actorId) where.actorId = options.actorId;
    if (options.from && options.to) where.createdAt = Between(options.from, options.to);

    const [items, total] = await this.auditRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (options.page - 1) * options.limit,
      take: options.limit,
    });
    return { items, total, page: options.page, limit: options.limit };
  }

  async findById(id: string): Promise<AuditLog> {
    const log = await this.auditRepository.findOne({ where: { id } });
    if (!log) throw new NotFoundException('Audit entry not found');
    return log;
  }
}
