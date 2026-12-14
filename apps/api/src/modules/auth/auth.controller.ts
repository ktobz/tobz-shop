import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { CurrentUser, Public } from '../../common/decorators';
import { AuthUser } from '../../common/decorators';
import { CsrfService } from '../../common/csrf';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  GoogleSignInDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './auth.dto';
import { ACCESS_COOKIE, REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './auth.cookies';
import { AuthResult, RequestContext } from './auth.types';

const GOOGLE_STATE_COOKIE = 'google_oauth_state';

function contextOf(request: Request): RequestContext {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
    requestId: (request as Request & { id?: string }).id,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly csrf: CsrfService,
  ) {}

  @Public()
  @Get('csrf')
  csrfToken(@Res({ passthrough: true }) response: Response): { csrfToken: string } {
    return { csrfToken: this.csrf.issue(response) };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('google')
  googleStart(@Res() response: Response): void {
    const frontendUrl = this.config.get<string>('frontendUrl', 'http://localhost:5173');
    try {
      const { url, state } = this.auth.googleAuthUrl();
      response.cookie(GOOGLE_STATE_COOKIE, state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.config.get<boolean>('cookies.secure', false),
        domain: this.config.get<string>('cookies.domain'),
        path: '/api/auth',
        maxAge: 10 * 60 * 1000,
      });
      response.redirect(url);
    } catch (error) {
      response.redirect(
        `${frontendUrl}/login?error=${encodeURIComponent((error as Error).message)}`,
      );
    }
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') googleError: string | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const frontendUrl = this.config.get<string>('frontendUrl', 'http://localhost:5173');
    const cookies = (request as Request & { cookies?: Record<string, string> }).cookies ?? {};
    const expectedState = cookies[GOOGLE_STATE_COOKIE];
    response.clearCookie(GOOGLE_STATE_COOKIE, {
      path: '/api/auth',
      domain: this.config.get<string>('cookies.domain'),
      secure: this.config.get<boolean>('cookies.secure', false),
      sameSite: 'lax',
    });

    const fail = (message: string): void => {
      response.redirect(`${frontendUrl}/login?error=${encodeURIComponent(message)}`);
    };

    if (googleError) return fail('Google sign-in was cancelled');
    if (!code) return fail('Google did not return an authorization code');
    if (!state || !expectedState || state !== expectedState) {
      return fail('Google sign-in state check failed. Please try again.');
    }

    try {
      const result = await this.auth.loginWithGoogleCode(code, contextOf(request));
      setAuthCookies(response, this.config, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        refreshExpiresAt: result.refreshExpiresAt,
      });
      response.redirect(`${frontendUrl}/auth/callback?status=success`);
    } catch (error) {
      fail((error as Error).message || 'Google sign-in failed');
    }
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthResult['user']; accessToken: string; expiresIn: number }> {
    const result = await this.auth.register(dto, contextOf(request));
    this.respond(result, response);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.accessExpiresIn };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthResult['user']; accessToken: string; expiresIn: number }> {
    const result = await this.auth.login(dto, contextOf(request));
    this.respond(result, response);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.accessExpiresIn };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('google')
  async google(
    @Body() dto: GoogleSignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthResult['user']; accessToken: string; expiresIn: number }> {
    const result = await this.auth.loginWithGoogle(dto, contextOf(request));
    this.respond(result, response);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.accessExpiresIn };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthResult['user']; accessToken: string; expiresIn: number }> {
    const cookieToken = (request.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    const result = await this.auth.refresh(dto.refreshToken ?? cookieToken, contextOf(request));
    this.respond(result, response);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.accessExpiresIn };
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const cookieToken = (request.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    await this.auth.logout(cookieToken, contextOf(request));
    clearAuthCookies(response, this.config);
    return { ok: true };
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<AuthResult['user']> {
    return this.auth.me(user.id);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ ok: true; devToken?: string }> {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() request: Request,
  ): Promise<{ ok: true }> {
    return this.auth.resetPassword(dto, contextOf(request));
  }

  @Public()
  @HttpCode(200)
  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ ok: true }> {
    return this.auth.verifyEmail(dto.token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('resend-verification')
  resendVerification(@Body() dto: ResendVerificationDto): Promise<{ ok: true }> {
    return this.auth.resendVerification(dto.email);
  }

  private respond(result: AuthResult, response: Response): void {
    setAuthCookies(response, this.config, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      refreshExpiresAt: result.refreshExpiresAt,
    });
    response.setHeader('X-Access-Token', result.accessToken);
  }
}
