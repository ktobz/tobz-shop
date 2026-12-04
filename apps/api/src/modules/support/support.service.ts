import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportTicket } from '../../database/entities';
import { ActivityService } from '../../realtime/activity.service';
import { AuditService } from '../../audit/audit.service';
import { paginate } from '../../common/pagination';
import { SubmitTicketDto } from '../users/users.dto';

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket) private readonly tickets: Repository<SupportTicket>,
    private readonly activity: ActivityService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: SubmitTicketDto, userId?: string | null): Promise<SupportTicket> {
    const priority = /refund|damaged|missing|fraud|chargeback/i.test(
      `${dto.subject} ${dto.message}`,
    )
      ? 'high'
      : 'normal';
    const ticket = await this.tickets.save(
      this.tickets.create({
        userId: userId ?? null,
        email: dto.email,
        subject: dto.subject,
        topic: dto.topic,
        message: dto.message,
        orderNumber: dto.orderNumber ?? null,
        priority,
        status: 'open',
      }),
    );
    this.activity.record({
      type: 'support',
      title: `Support ticket: ${ticket.subject}`,
      description: `${ticket.email} · ${ticket.topic} · ${ticket.priority}`,
      severity: priority === 'high' ? 'warning' : 'info',
      data: { ticketId: ticket.id, orderNumber: ticket.orderNumber },
    });
    return ticket;
  }

  async listForUser(userId: string): Promise<SupportTicket[]> {
    return this.tickets.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  async adminList(options: { page?: number; limit?: number; status?: string }): Promise<unknown> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 25;
    const where: Record<string, unknown> = {};
    if (options.status) where.status = options.status;
    const [items, total] = await this.tickets.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(items, total, page, limit);
  }

  async update(
    id: string,
    dto: { status?: SupportTicket['status']; priority?: SupportTicket['priority'] },
    actorId: string,
  ): Promise<SupportTicket> {
    const ticket = await this.tickets.findOne({ where: { id } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    const before = { status: ticket.status, priority: ticket.priority };
    if (dto.status) ticket.status = dto.status;
    if (dto.priority) ticket.priority = dto.priority;
    await this.tickets.save(ticket);
    await this.audit.record({
      action: 'settings.update',
      entityType: 'support_ticket',
      entityId: id,
      actorId,
      before,
      after: { status: ticket.status, priority: ticket.priority },
    });
    return ticket;
  }
}
