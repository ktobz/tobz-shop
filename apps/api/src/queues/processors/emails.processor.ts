import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { MailerService } from '../mailer.service';
import { EmailJob, QUEUE_EMAILS } from '../queue-names';

@Processor(QUEUE_EMAILS)
export class EmailsProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailsProcessor.name);

  constructor(private readonly mailer: MailerService) {
    super();
  }

  async process(job: Job<EmailJob>): Promise<void> {
    if (job.name === 'send') {
      await this.mailer.send(job.data);
      this.logger.debug(`Email sent to ${job.data.to}`);
    }
  }
}
