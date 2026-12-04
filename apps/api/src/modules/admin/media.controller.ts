import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { promises as fs } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';
import { RequirePermissions } from '../../common/decorators';
import { JobsService } from '../../queues/jobs.service';

const ALLOWED = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['image/avif', '.avif'],
]);
const NAME_RE = /^[a-zA-Z0-9._-]+$/;

@ApiTags('admin/media')
@ApiBearerAuth()
@Controller('admin/media')
export class MediaController {
  constructor(private readonly jobs: JobsService) {}

  @Post('upload')
  @RequirePermissions('catalog:write')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async upload(@UploadedFile() file?: Express.Multer.File): Promise<Record<string, unknown>> {
    if (!file) throw new BadRequestException('No file uploaded');
    const extension = ALLOWED.get(file.mimetype);
    if (!extension) throw new BadRequestException('Unsupported image type');
    const dir = join(process.cwd(), 'storage', 'uploads');
    await fs.mkdir(dir, { recursive: true });
    const name = `${randomUUID()}${extension}`;
    const filePath = join(dir, name);
    await fs.writeFile(filePath, file.buffer);
    await this.jobs.optimizeImage(filePath, join(process.cwd(), 'storage', 'optimized'));
    return {
      ok: true,
      name,
      url: `/media/uploads/${name}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Get()
  @RequirePermissions('catalog:read')
  async list(): Promise<unknown> {
    const root = join(process.cwd(), 'storage');
    const result: Array<Record<string, unknown>> = [];
    for (const scope of ['uploads', 'optimized']) {
      const dir = join(root, scope);
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile()) continue;
          const stat = await fs.stat(join(dir, entry.name));
          result.push({
            name: entry.name,
            scope,
            url: `/media/${scope}/${entry.name}`,
            size: stat.size,
            modifiedAt: stat.mtime,
          });
        }
      } catch {
        /* directory may not exist yet */
      }
    }
    return result.sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
  }

  @Delete(':scope/:name')
  @RequirePermissions('catalog:write')
  async remove(@Param('scope') scope: string, @Param('name') name: string): Promise<{ ok: true }> {
    if (!['uploads', 'optimized'].includes(scope) || !NAME_RE.test(name)) {
      throw new BadRequestException('Invalid media path');
    }
    await fs.rm(join(process.cwd(), 'storage', scope, name), { force: true });
    return { ok: true };
  }
}
