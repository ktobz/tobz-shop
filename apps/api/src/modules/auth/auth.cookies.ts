import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { parseDurationMs } from '../../common/utils';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/auth';

export function setAuthCookies(
  response: Response,
  config: ConfigService,
  tokens: { accessToken: string; refreshToken: string; refreshExpiresAt: Date },
): void {
  const secure = config.get<boolean>('cookies.secure', false);
  const domain = config.get<string>('cookies.domain');

  const accessTtl = parseDurationMs(config.get<string>('jwt.accessTtl', '15m'), 900_000);
  response.cookie(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    domain,
    path: '/',
    maxAge: accessTtl,
  });

  const refreshTtl = Math.max(0, tokens.refreshExpiresAt.getTime() - Date.now());
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    domain,
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshTtl,
  });
}

export function clearAuthCookies(response: Response, config: ConfigService): void {
  const secure = config.get<boolean>('cookies.secure', false);
  const domain = config.get<string>('cookies.domain');
  response.clearCookie(ACCESS_COOKIE, { path: '/', domain, secure, sameSite: 'lax' });
  response.clearCookie(REFRESH_COOKIE, {
    path: REFRESH_COOKIE_PATH,
    domain,
    secure,
    sameSite: 'lax',
  });
}
