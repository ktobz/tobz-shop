import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SupportPriority, SupportStatus } from '../../common/enums';

@Entity('support_tickets')
@Index(['status', 'createdAt'])
@Index(['userId', 'createdAt'])
export class SupportTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 320 })
  email: string;

  @Column({ type: 'varchar', length: 200 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 160 })
  topic: string;

  @Column({ name: 'order_number', type: 'varchar', length: 32, nullable: true })
  orderNumber: string | null;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: SupportStatus;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: SupportPriority;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
