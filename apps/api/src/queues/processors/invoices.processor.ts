import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { promises as fs } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import { Repository } from 'typeorm';
import { Order } from '../../database/entities';
import { formatMoney } from '../../common/utils';
import { QUEUE_INVOICES } from '../queue-names';

@Processor(QUEUE_INVOICES)
export class InvoicesProcessor extends WorkerHost {
  private readonly logger = new Logger(InvoicesProcessor.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
  ) {
    super();
  }

  async process(job: Job<{ orderId: string }>): Promise<void> {
    if (job.name !== 'generate') return;
    const order = await this.orders.findOne({
      where: { id: job.data.orderId },
      relations: { items: true },
    });
    if (!order) return;

    const dir = join(process.cwd(), 'storage', 'invoices');
    await fs.mkdir(dir, { recursive: true });
    const path = join(dir, `${order.orderNumber}.pdf`);

    await new Promise<void>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48 });
      const stream = require('fs').createWriteStream(path);
      doc.pipe(stream);
      doc.fontSize(22).fillColor('#00685F').text('tobzshop', { continued: false });
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#6b7280').text('Invoice / receipt');
      doc.moveDown(1.2);
      doc.fillColor('#111827').fontSize(14).text(`Order ${order.orderNumber}`);
      doc.fontSize(10).fillColor('#374151').text(`Placed ${order.placedAt.toISOString()}`);
      doc.text(`Status ${order.status.toUpperCase()}`);
      doc.moveDown(1);
      doc.fontSize(11).fillColor('#111827').text('Ship to');
      doc.fontSize(10).fillColor('#374151');
      const address = order.shippingAddress;
      doc.text(address.fullName);
      doc.text(address.line1);
      if (address.line2) doc.text(address.line2);
      doc.text(`${address.city} ${address.state ?? ''} ${address.postalCode}`);
      doc.text(address.country);
      doc.moveDown(1.2);

      for (const item of order.items) {
        doc
          .fontSize(10)
          .fillColor('#111827')
          .text(`${item.quantity} × ${item.productTitle}${item.variantLabel ? ` (${item.variantLabel})` : ''}`, { continued: true })
          .fillColor('#374151')
          .text(formatMoney(item.totalCents, order.currency), { align: 'right' });
      }

      doc.moveDown(1);
      const rows: Array<[string, number]> = [
        ['Subtotal', order.subtotalCents],
        ['Discount', -order.discountCents],
        ['Shipping', order.shippingCents],
        ['Tax', order.taxCents],
        ['Total', order.totalCents],
      ];
      for (const [label, value] of rows) {
        doc
          .fontSize(label === 'Total' ? 12 : 10)
          .fillColor(label === 'Total' ? '#00685F' : '#374151')
          .text(label, { continued: true })
          .text(formatMoney(value, order.currency), { align: 'right' });
      }
      doc.end();
      stream.on('finish', () => resolve());
      stream.on('error', reject);
    });

    this.logger.log(`Invoice generated at ${path}`);
  }
}
