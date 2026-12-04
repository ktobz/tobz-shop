import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { AuthUser, IS_OPTIONAL_AUTH_KEY, IS_PUBLIC_KEY } from './decorators';
import { Permission, RoleKey, ROLE_PERMISSIONS } from './enums';

interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: RoleKey[];
  permissions: Permission[];
  sid?: string;
  typ: 'access';
}

export function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  return cookies?.access_token ?? null;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isOptional = this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = extractAccessToken(request);
    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException('Authentication required');
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get<string>('jwt.accessSecret'),
      });
      if (payload.typ !== 'access') throw new UnauthorizedException('Invalid token type');
      request.user = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles ?? ['customer'],
        permissions: payload.permissions ?? [],
        sessionId: payload.sid,
      };
      return true;
    } catch (error) {
      if (isPublic || isOptional) return true;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}

export function permissionsForRoles(roles: RoleKey[]): Permission[] {
  const set = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[role] ?? []) set.add(permission);
  }
  return [...set];
}
