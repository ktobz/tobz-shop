import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { CartIdentity } from './cart.service';

export const CART_SESSION_COOKIE = 'cart_session';

export function resolveCartIdentity(
  request: Request,
  response: Response,
  config: ConfigService,
): CartIdentity {
  const user = (request as Request & { user?: { id: string; email?: string } }).user;
  const cookies = (request as Request & { cookies?: Record<string, string> }).cookies ?? {};
  let sessionId =
    cookies[CART_SESSION_COOKIE] ?? (request.headers['x-cart-session'] as string | undefined);
  if (!user && !sessionId) sessionId = randomUUID();
  if (sessionId && !cookies[CART_SESSION_COOKIE]) {
    response.cookie(CART_SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.get<boolean>('cookies.secure', false),
      domain: config.get<string>('cookies.domain'),
      path: '/',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
  }
  return {
    userId: user?.id ?? null,
    sessionId: sessionId ?? null,
    email: user?.email ?? null,
  } as CartIdentity;
}
