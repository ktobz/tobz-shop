import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { randomBytes, timingSafeEqual } from 'crypto';

export const SKIP_CSRF_KEY = 'skipCsrf';
export const SkipCsrf = (): MethodDecorator & ClassDecorator => SetMetadata(SKIP_CSRF_KEY, true);

export const CSRF_COOKIE = 'csrf_token';
export const CSRF_HEADER = 'x-csrf-token';

@Injectable()
export class CsrfService {
  constructor(private readonly config: ConfigService) {}

  issue(response: Response): string {
    const token = randomBytes(24).toString('hex');
    response.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: this.config.get<boolean>('cookies.secure', false),
      domain: this.config.get<string>('cookies.domain'),
      path: '/',
      maxAge: 1000 * 60 * 60 * 8,
    });
    return token;
  }

  validate(request: Request): boolean {
    const cookies = (request as Request & { cookies?: Record<string, string> }).cookies ?? {};
    const cookieToken = cookies[CSRF_COOKIE];
    const headerToken = request.headers[CSRF_HEADER];
    if (!cookieToken || typeof headerToken !== 'string') return false;
    const a = Buffer.from(cookieToken);
    const b = Buffer.from(headerToken);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly csrf: CsrfService,
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    if (request.headers.authorization?.startsWith('Bearer ')) return true;
    if (this.config.get<string>('nodeEnv') !== 'production' && process.env.CSRF_ENFORCE !== 'true') {
      return true;
    }
    if (!this.csrf.validate(request)) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }
    return true;
  }
}
