import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const started = process.hrtime.bigint();
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const route = ((request.route as { path?: string } | undefined)?.path) ?? request.path;

    return next.handle().pipe(
      tap({
        next: () => this.finish(route, request, response.statusCode, started),
        error: (error: { status?: number }) =>
          this.finish(route, request, error?.status ?? 500, started),
      }),
    );
  }

  private finish(route: string, request: Request, status: number, started: bigint): void {
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    this.metrics.observe(route, request.method, status, durationMs);
  }
}
