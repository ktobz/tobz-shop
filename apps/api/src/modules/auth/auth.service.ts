import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import {
  EmailVerificationToken,
  PasswordResetToken,
  RefreshToken,
  Role,
  User,
} from '../../database/entities';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../realtime/activity.service';
import { JobsService } from '../../queues/jobs.service';
import { permissionsForRoles } from '../../common/jwt-auth.guard';
import { Permission, RoleKey, ROLE_PERMISSIONS } from '../../common/enums';
import { addDays, parseDurationMs, randomToken, sha256 } from '../../common/utils';
import {
  ForgotPasswordDto,
  GoogleSignInDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { AuthResult, PublicUser, RequestContext } from './auth.types';

interface GoogleIdentityPayload {
  email?: string;
  email_verified?: boolean;
  sub?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  aud?: string;
  iss?: string;
  exp?: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(PasswordResetToken)
    private readonly passwordResets: Repository<PasswordResetToken>,
    @InjectRepository(EmailVerificationToken)
    private readonly emailTokens: Repository<EmailVerificationToken>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly activity: ActivityService,
    private readonly jobs: JobsService,
  ) {
    this.googleClient = new OAuth2Client(this.config.get<string>('google.clientId'));
  }

  async register(dto: RegisterDto, ctx: RequestContext): Promise<AuthResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.users.findOne({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const customerRole = await this.getOrCreateRole('customer');

    const user = await this.users.save(
      this.users.create({
        email,
        passwordHash,
        firstName: dto.firstName?.trim() || null,
        lastName: dto.lastName?.trim() || null,
        phone: dto.phone?.trim() || null,
        roles: [customerRole],
      }),
    );

    const result = await this.issueTokens(user, ctx);
    await this.sendVerificationEmail(user);

    await this.audit.record({
      action: 'auth.register',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      actorEmail: user.email,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      after: { email: user.email },
    });
    this.activity.record({
      type: 'auth',
      title: 'New customer registered',
      description: `${user.email} joined tobzshop`,
      severity: 'success',
      data: { userId: user.id },
    });

    return result;
  }

  async login(dto: LoginDto, ctx: RequestContext): Promise<AuthResult> {
    const user = await this.users.findOne({ where: { email: dto.email.trim().toLowerCase() } });
    if (!user?.passwordHash) throw new UnauthorizedException('Invalid email or password');
    if (user.status !== 'active') throw new ForbiddenException('Account is not active');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      await this.audit.record({
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
        actorEmail: user.email,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        after: { success: false },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    user.lastLoginAt = new Date();
    await this.users.save(user);

    const result = await this.issueTokens(user, ctx);
    await this.audit.record({
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      actorEmail: user.email,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      after: { success: true },
    });
    return result;
  }

  googleAuthUrl(): { url: string; state: string } {
    const clientId = this.config.get<string>('google.clientId');
    const clientSecret = this.config.get<string>('google.clientSecret');
    const callbackUrl = this.config.get<string>('google.callbackUrl');
    if (!clientId || !clientSecret || !callbackUrl) {
      throw new BadRequestException('Google sign-in is not configured');
    }
    const state = randomToken(24);
    const client = new OAuth2Client(clientId, clientSecret, callbackUrl);
    const url = client.generateAuthUrl({
      access_type: 'offline',
      scope: ['openid', 'email', 'profile'],
      prompt: 'select_account',
      include_granted_scopes: true,
      state,
    });
    return { url, state };
  }

  async loginWithGoogleCode(code: string, ctx: RequestContext): Promise<AuthResult> {
    const clientId = this.config.get<string>('google.clientId');
    const clientSecret = this.config.get<string>('google.clientSecret');
    const callbackUrl = this.config.get<string>('google.callbackUrl');
    if (!clientId || !clientSecret) throw new BadRequestException('Google sign-in is not configured');

    const client = new OAuth2Client(clientId, clientSecret, callbackUrl);
    let idToken: string | undefined;
    try {
      const result = await client.getToken(code);
      idToken = result.tokens.id_token ?? undefined;
    } catch {
      throw new UnauthorizedException('Google authorization code could not be exchanged');
    }
    if (!idToken) throw new UnauthorizedException('Google did not return an identity token');

    let payload: GoogleIdentityPayload;
    try {
      payload = JSON.parse(
        Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'),
      ) as GoogleIdentityPayload;
    } catch {
      throw new UnauthorizedException('Google identity token could not be read');
    }
    if (payload.aud !== clientId) {
      throw new UnauthorizedException('Google token audience does not match this application');
    }
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(String(payload.iss))) {
      throw new UnauthorizedException('Google token issuer is invalid');
    }
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      throw new UnauthorizedException('Google token has expired');
    }
    return this.upsertGoogleUser(payload, ctx);
  }

  async loginWithGoogle(dto: GoogleSignInDto, ctx: RequestContext): Promise<AuthResult> {
    const clientId = this.config.get<string>('google.clientId');
    if (!clientId) throw new BadRequestException('Google sign-in is not configured');

    let payload: GoogleIdentityPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
      payload = ticket.getPayload() as GoogleIdentityPayload | undefined;
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }
    if (!payload) throw new UnauthorizedException('Invalid Google token');
    return this.upsertGoogleUser(payload, ctx);
  }

  private async upsertGoogleUser(
    payload: GoogleIdentityPayload,
    ctx: RequestContext,
  ): Promise<AuthResult> {
    if (!payload.email || !payload.sub) {
      throw new UnauthorizedException('Google account missing email');
    }
    const email = payload.email.toLowerCase();
    let user = await this.users.findOne({
      where: [{ googleId: payload.sub }, { email }],
    });

    if (!user) {
      const customerRole = await this.getOrCreateRole('customer');
      user = await this.users.save(
        this.users.create({
          email,
          googleId: payload.sub,
          emailVerifiedAt: payload.email_verified ? new Date() : null,
          firstName: payload.given_name ?? null,
          lastName: payload.family_name ?? null,
          avatarUrl: payload.picture ?? null,
          roles: [customerRole],
        }),
      );
    } else {
      let changed = false;
      if (!user.googleId) {
        user.googleId = payload.sub;
        changed = true;
      }
      if (payload.email_verified && !user.emailVerifiedAt) {
        user.emailVerifiedAt = new Date();
        changed = true;
      }
      if (payload.picture && !user.avatarUrl) {
        user.avatarUrl = payload.picture;
        changed = true;
      }
      if (changed) user = await this.users.save(user);
    }

    if (user.status !== 'active') throw new ForbiddenException('Account is not active');
    return this.issueTokens(user, ctx);
  }

  async refresh(refreshToken: string | undefined, ctx: RequestContext): Promise<AuthResult> {
    if (!refreshToken) throw new UnauthorizedException('Missing refresh token');
    const tokenHash = sha256(refreshToken);
    const stored = await this.refreshTokens.findOne({ where: { tokenHash } });
    if (!stored) throw new UnauthorizedException('Invalid refresh token');

    if (stored.revokedAt) {
      await this.refreshTokens.update(
        { familyId: stored.familyId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      await this.audit.record({
        action: 'auth.refresh_reuse',
        entityType: 'refresh_token',
        entityId: stored.id,
        actorId: stored.userId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        after: { familyId: stored.familyId },
      });
      throw new UnauthorizedException('Refresh token reuse detected — session revoked');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const user = await this.users.findOne({
      where: { id: stored.userId },
      relations: { roles: true },
    });
    if (!user || user.status !== 'active') throw new UnauthorizedException('Account unavailable');

    const nextToken = `rt_${randomToken(32)}`;
    const nextHash = sha256(nextToken);
    const refreshTtlMs = parseDurationMs(this.config.get<string>('jwt.refreshTtl', '30d'), 2_592_000_000);
    const expiresAt = new Date(Date.now() + refreshTtlMs);

    stored.revokedAt = new Date();
    stored.replacedByHash = nextHash;
    await this.refreshTokens.save(stored);
    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        tokenHash: nextHash,
        familyId: stored.familyId,
        expiresAt,
        userAgent: ctx.userAgent ?? null,
        ip: ctx.ip ?? null,
      }),
    );

    const roles = this.roleKeys(user);
    const permissions = permissionsForRoles(roles);
    const accessToken = await this.signAccess(user, roles, permissions, stored.familyId);
    return {
      user: this.serialize(user),
      accessToken,
      refreshToken: nextToken,
      accessExpiresIn: Math.floor(
        parseDurationMs(this.config.get<string>('jwt.accessTtl', '15m'), 900_000) / 1000,
      ),
      refreshExpiresAt: expiresAt,
    };
  }

  async logout(refreshToken: string | undefined, ctx: RequestContext): Promise<void> {
    if (!refreshToken) return;
    const stored = await this.refreshTokens.findOne({ where: { tokenHash: sha256(refreshToken) } });
    if (stored && !stored.revokedAt) {
      stored.revokedAt = new Date();
      await this.refreshTokens.save(stored);
      await this.audit.record({
        action: 'auth.logout',
        entityType: 'refresh_token',
        entityId: stored.id,
        actorId: stored.userId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
    }
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findOne({ where: { id: userId }, relations: { roles: true } });
    if (!user) throw new UnauthorizedException('User not found');
    return this.serialize(user);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ ok: true; devToken?: string }> {
    const user = await this.users.findOne({ where: { email: dto.email.trim().toLowerCase() } });
    if (!user) return { ok: true };

    const token = randomToken(32);
    await this.passwordResets.save(
      this.passwordResets.create({
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: addDays(new Date(), 1),
      }),
    );

    const link = `${this.config.get<string>('frontendUrl')}/reset-password?token=${token}`;
    await this.jobs.email({
      to: user.email,
      subject: 'Reset your tobzshop password',
      template: 'password-reset',
      html: this.emailShell(
        'Reset your password',
        'We received a request to reset your tobzshop password. This link expires in 24 hours.',
        'Reset password',
        link,
      ),
      text: `Reset your password: ${link}`,
    });

    const devToken = this.config.get<string>('nodeEnv') !== 'production' ? token : undefined;
    return { ok: true, ...(devToken ? { devToken } : {}) };
  }

  async resetPassword(dto: ResetPasswordDto, ctx: RequestContext): Promise<{ ok: true }> {
    const stored = await this.passwordResets.findOne({
      where: { tokenHash: sha256(dto.token) },
    });
    if (!stored || stored.usedAt || stored.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Reset token is invalid or expired');
    }
    const user = await this.users.findOne({ where: { id: stored.userId } });
    if (!user) throw new BadRequestException('Reset token is invalid or expired');

    user.passwordHash = await bcrypt.hash(dto.password, 12);
    await this.users.save(user);
    stored.usedAt = new Date();
    await this.passwordResets.save(stored);
    await this.refreshTokens.update(
      { userId: user.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.audit.record({
      action: 'user.update',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      actorEmail: user.email,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      after: { passwordChanged: true },
    });
    return { ok: true };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const stored = await this.emailTokens.findOne({ where: { tokenHash: sha256(token) } });
    if (!stored || stored.usedAt || stored.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Verification token is invalid or expired');
    }
    const user = await this.users.findOne({ where: { id: stored.userId } });
    if (!user) throw new BadRequestException('Verification token is invalid or expired');
    user.emailVerifiedAt = new Date();
    await this.users.save(user);
    stored.usedAt = new Date();
    await this.emailTokens.save(stored);
    return { ok: true };
  }

  async resendVerification(email: string): Promise<{ ok: true }> {
    const user = await this.users.findOne({ where: { email: email.trim().toLowerCase() } });
    if (user && !user.emailVerifiedAt) {
      await this.emailTokens.update(
        { userId: user.id, usedAt: IsNull() },
        { usedAt: new Date() },
      );
      await this.sendVerificationEmail(user);
    }
    return { ok: true };
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = randomToken(32);
    await this.emailTokens.save(
      this.emailTokens.create({
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: addDays(new Date(), 2),
      }),
    );
    const link = `${this.config.get<string>('frontendUrl')}/verify-email?token=${token}`;
    await this.jobs.email({
      to: user.email,
      subject: 'Verify your tobzshop email',
      template: 'verify-email',
      html: this.emailShell(
        'Welcome to tobzshop',
        'Confirm your email address to unlock order tracking, wishlists and faster checkout.',
        'Verify email',
        link,
      ),
      text: `Verify your email: ${link}`,
    });
  }

  private async issueTokens(user: User, ctx: RequestContext): Promise<AuthResult> {
    const roles = this.roleKeys(user);
    const permissions = permissionsForRoles(roles);
    const familyId = randomUUID();
    const refreshToken = `rt_${randomToken(32)}`;
    const refreshTtlMs = parseDurationMs(this.config.get<string>('jwt.refreshTtl', '30d'), 2_592_000_000);
    const expiresAt = new Date(Date.now() + refreshTtlMs);

    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        tokenHash: sha256(refreshToken),
        familyId,
        expiresAt,
        userAgent: ctx.userAgent ?? null,
        ip: ctx.ip ?? null,
      }),
    );

    const accessToken = await this.signAccess(user, roles, permissions, familyId);
    return {
      user: this.serialize(user),
      accessToken,
      refreshToken,
      accessExpiresIn: Math.floor(
        parseDurationMs(this.config.get<string>('jwt.accessTtl', '15m'), 900_000) / 1000,
      ),
      refreshExpiresAt: expiresAt,
    };
  }

  private signAccess(
    user: User,
    roles: RoleKey[],
    permissions: Permission[],
    sessionId: string,
  ): Promise<string> {
    return this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        roles,
        permissions,
        sid: sessionId,
        typ: 'access',
      },
      {
        secret: this.config.get<string>('jwt.accessSecret'),
        expiresIn: this.config.get<string>('jwt.accessTtl', '15m') as any,
      },
    );
  }

  private roleKeys(user: User): RoleKey[] {
    const keys = (user.roles ?? []).map((role) => role.key as RoleKey);
    return keys.length ? keys : ['customer'];
  }

  private serialize(user: User): PublicUser {
    const roles = this.roleKeys(user);
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      emailVerified: Boolean(user.emailVerifiedAt),
      status: user.status,
      roles,
      permissions: permissionsForRoles(roles),
      createdAt: user.createdAt,
    };
  }

  private async getOrCreateRole(key: RoleKey): Promise<Role> {
    const existing = await this.roles.findOne({ where: { key } });
    if (existing) return existing;
    return this.roles.save(
      this.roles.create({
        key,
        name: key.charAt(0).toUpperCase() + key.slice(1),
        permissions: ROLE_PERMISSIONS[key],
        isSystem: true,
      }),
    );
  }

  private emailShell(title: string, body: string, cta: string, link: string): string {
    return `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Inter,Arial,sans-serif;color:#111827">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
          <tr><td style="padding:28px 32px;background:#00685F;color:#ffffff;font-size:22px;font-weight:700">tobzshop</td></tr>
          <tr><td style="padding:32px">
            <h1 style="margin:0 0 12px;font-size:24px;color:#111827">${title}</h1>
            <p style="margin:0 0 24px;line-height:1.6;color:#4b5563">${body}</p>
            <a href="${link}" style="display:inline-block;background:#0D9488;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">${cta}</a>
            <p style="margin:24px 0 0;font-size:12px;color:#9ca3af">If you did not request this, you can safely ignore this email.</p>
          </td></tr>
        </table>
      </td></tr></table>
    </body></html>`;
  }
}
