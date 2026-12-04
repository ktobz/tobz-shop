import { Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { EmailJob } from './queue-names';

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor() {
    this.from = process.env.MAIL_FROM ?? 'tobzshop <no-reply@tobzshop.test>';
    const host = process.env.SMTP_HOST;
    const port = Number.parseInt(process.env.SMTP_PORT ?? '587', 10);
    if (host) {
      this.transporter = createTransport({
        host,
        port,
        secure: process.env.SMTP_SECURE === 'true',
        auth:
          process.env.SMTP_USER && process.env.SMTP_PASSWORD
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
            : undefined,
      });
    } else {
      this.transporter = null;
    }
  }

  async send(job: EmailJob): Promise<void> {
    if (!this.transporter) {
      this.logger.log(
        `[mail:dev] to=${job.to} subject="${job.subject}" template=${job.template ?? 'inline'}`,
      );
      return;
    }
    await this.transporter.sendMail({
      from: this.from,
      to: job.to,
      subject: job.subject,
      html: job.html,
      text: job.text,
    });
  }
}
