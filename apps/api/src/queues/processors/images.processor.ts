import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { promises as fs } from 'fs';
import { basename, extname, join } from 'path';
import sharp from 'sharp';
import { QUEUE_IMAGES } from '../queue-names';

@Processor(QUEUE_IMAGES)
export class ImagesProcessor extends WorkerHost {
  private readonly logger = new Logger(ImagesProcessor.name);

  async process(job: Job<{ inputPath: string; outputDir: string }>): Promise<void> {
    if (job.name !== 'optimize') return;
    const { inputPath, outputDir } = job.data;
    await fs.mkdir(outputDir, { recursive: true });
    const name = basename(inputPath, extname(inputPath));
    const output = join(outputDir, `${name}.webp`);
    await sharp(inputPath)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(output);
    this.logger.log(`Optimized ${inputPath} → ${output}`);
  }
}
