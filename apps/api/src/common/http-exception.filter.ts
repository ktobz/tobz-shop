import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as Sentry from '@sentry/node';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code = 'INTERNAL_ERROR';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        message = (record.message as string | string[]) ?? exception.message;
        code = (record.code as string) ?? HttpStatus[status] ?? 'HTTP_ERROR';
        details = record.details;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      this.logger.error(
        `${request.method} ${request.url} → ${message}`,
        exception.stack,
      );
    }

    if (status >= 500) {
      try {
        if (Sentry.getClient()) Sentry.captureException(exception);
      } catch {
        /* Sentry is best-effort */
      }
    }

    response.status(status).json({
      success: false,
      error: {
        code,
        message,
        details,
        requestId: request.id,
        path: request.url,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
