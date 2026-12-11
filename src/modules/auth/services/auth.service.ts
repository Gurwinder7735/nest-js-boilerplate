import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthActionTokenType } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { ErrorCode } from '@/common/enums/error-code.enum';
import { BusinessConflictException } from '@/common/exceptions/app.exception';
import type {
  AuthenticatedUser,
  JwtAccessPayload,
  JwtRefreshPayload,
} from '@/common/interfaces/authenticated-user.interface';
import { generateOpaqueToken, sha256Hex } from '@/common/utils/crypto.util';
import { appConfig } from '@/config/app.config';
import { authConfig } from '@/config/auth.config';
import { EmailService } from '@/infrastructure/email/email.service';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { JOB_NAMES } from '@/infrastructure/queue/queue.constants';
import { QueueService } from '@/infrastructure/queue/queue.service';
import { RolesRepository } from '@/modules/roles/repositories/roles.repository';
import { UsersRepository } from '@/modules/users/repositories/users.repository';
import { mapUserToAuthenticatedUser } from '@/modules/users/services/users.service';
import type { LoginDto, RegisterDto, ResetPasswordDto } from '../dto/auth.dto';
import { AuthRepository } from '../repositories/auth.repository';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

function parseDurationToMs(spec: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(spec.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * (multipliers[unit ?? 'm'] ?? 60_000);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly rolesRepo: RolesRepository,
    private readonly authRepo: AuthRepository,
    private readonly jwtService: JwtService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
    @Inject(appConfig.KEY)
    private readonly appCfg: ConfigType<typeof appConfig>,
    private readonly emailService: EmailService,
    private readonly queueService: QueueService,
    private readonly logger: AppLoggerService,
  ) {}

  async register(
    dto: RegisterDto,
    meta: RequestMeta = {},
  ): Promise<{ user: AuthenticatedUser; tokens: AuthTokenPair }> {
    const existing = await this.usersRepo.findByEmail(dto.email);
    if (existing) {
      throw new BusinessConflictException('An account with this email already exists');
    }

    const defaultRole = await this.rolesRepo.findByName('user');
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.usersRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      isActive: true,
      isEmailVerified: false,
      roleIds: defaultRole ? [defaultRole.id] : [],
    });

    const rawVerifyToken = generateOpaqueToken(32);
    await this.authRepo.createActionToken({
      userId: created.id,
      tokenHash: sha256Hex(rawVerifyToken),
      type: AuthActionTokenType.EMAIL_VERIFICATION,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${this.appCfg.url}/verify-email?token=${rawVerifyToken}`;
    await this.emailService.sendVerificationEmail(
      created.email,
      created.firstName ?? created.email,
      verifyUrl,
    );

    await this.queueService.enqueueBackgroundJob(JOB_NAMES.WELCOME_EMAIL, {
      taskType: 'welcome-email',
      recipientEmail: created.email,
    });

    const tokens = await this.issueTokenPair(created.id, created.email, meta);
    return {
      user: mapUserToAuthenticatedUser(created),
      tokens,
    };
  }

  async login(
    dto: LoginDto,
    meta: RequestMeta = {},
  ): Promise<{ user: AuthenticatedUser; tokens: AuthTokenPair }> {
    const user = await this.usersRepo.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid email or password',
      });
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid email or password',
      });
    }

    if (!user.isActive) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'User account is deactivated',
      });
    }

    await this.usersRepo.update(user.id, { lastLoginAt: new Date() });
    const tokens = await this.issueTokenPair(user.id, user.email, meta);

    return {
      user: mapUserToAuthenticatedUser(user),
      tokens,
    };
  }

  async refreshTokens(refreshToken: string, meta: RequestMeta = {}): Promise<AuthTokenPair> {
    if (!refreshToken) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Refresh token is missing',
      });
    }

    let payload: JwtRefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(refreshToken, {
        secret: this.authCfg.jwtRefreshSecret,
      });
    } catch {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid or expired refresh token',
      });
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.familyId) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid refresh token payload',
      });
    }

    const tokenHash = sha256Hex(refreshToken);
    const stored = await this.authRepo.findRefreshTokenByHash(tokenHash);

    if (!stored) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Refresh token session not found',
      });
    }

    // Reuse detection: if a previously rotated/revoked token is re-presented, revoke the entire token family
    if (stored.revokedAt) {
      await this.authRepo.revokeTokenFamily(stored.familyId);
      this.logger.warn(
        `Refresh token reuse detected for userId=${stored.userId} familyId=${stored.familyId}; family revoked`,
        AuthService.name,
      );
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_REUSE_DETECTED,
        message: 'Refresh token reuse detected. Session has been revoked.',
      });
    }

    if (stored.expiresAt <= new Date()) {
      await this.authRepo.revokeRefreshTokenByHash(tokenHash);
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_EXPIRED,
        message: 'Refresh token has expired',
      });
    }

    const user = await this.usersRepo.findById(stored.userId);
    if (!user || !user.isActive) {
      await this.authRepo.revokeTokenFamily(stored.familyId);
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'User account is unavailable',
      });
    }

    const nextPair = await this.signTokens(user.id, user.email, stored.familyId);
    const refreshTtlMs = parseDurationToMs(this.authCfg.jwtRefreshExpiresIn, 7 * 86_400_000);

    await this.authRepo.rotateRefreshToken({
      currentTokenId: stored.id,
      newTokenHash: sha256Hex(nextPair.refreshToken),
      userId: user.id,
      familyId: stored.familyId,
      expiresAt: new Date(Date.now() + refreshTtlMs),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return nextPair;
  }

  async logout(refreshToken?: string, userId?: string, allSessions = false): Promise<void> {
    if (allSessions && userId) {
      await this.authRepo.revokeAllUserRefreshTokens(userId);
      return;
    }
    if (refreshToken) {
      await this.authRepo.revokeRefreshTokenByHash(sha256Hex(refreshToken));
    }
  }

  async getActiveSessions(userId: string) {
    return this.authRepo.listActiveSessions(userId);
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.authRepo.revokeSessionById(userId, sessionId);
    return { revoked: true };
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.usersRepo.findByEmail(email);
    if (!user || !user.isActive) {
      // Do not leak email existence
      return;
    }

    const rawToken = generateOpaqueToken(32);
    await this.authRepo.createActionToken({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      type: AuthActionTokenType.PASSWORD_RESET,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const resetUrl = `${this.appCfg.url}/reset-password?token=${rawToken}`;
    await this.emailService.sendPasswordResetEmail(
      user.email,
      user.firstName ?? user.email,
      resetUrl,
    );
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenRecord = await this.authRepo.findValidActionToken(
      sha256Hex(dto.token),
      AuthActionTokenType.PASSWORD_RESET,
    );

    if (!tokenRecord) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: 'Invalid or expired password reset token',
      });
    }

    const passwordHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });
    await this.usersRepo.update(tokenRecord.userId, { passwordHash });
    await this.authRepo.markActionTokenUsed(tokenRecord.id);
    await this.authRepo.revokeAllUserRefreshTokens(tokenRecord.userId);
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const tokenRecord = await this.authRepo.findValidActionToken(
      sha256Hex(rawToken),
      AuthActionTokenType.EMAIL_VERIFICATION,
    );

    if (!tokenRecord) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: 'Invalid or expired email verification token',
      });
    }

    await this.usersRepo.update(tokenRecord.userId, { isEmailVerified: true });
    await this.authRepo.markActionTokenUsed(tokenRecord.id);
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.usersRepo.findById(userId);
    if (!user || user.isEmailVerified) {
      return;
    }

    const rawToken = generateOpaqueToken(32);
    await this.authRepo.createActionToken({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      type: AuthActionTokenType.EMAIL_VERIFICATION,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${this.appCfg.url}/verify-email?token=${rawToken}`;
    await this.emailService.sendVerificationEmail(
      user.email,
      user.firstName ?? user.email,
      verifyUrl,
    );
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    meta: RequestMeta,
  ): Promise<AuthTokenPair> {
    const familyId = randomUUID();
    const pair = await this.signTokens(userId, email, familyId);
    const refreshTtlMs = parseDurationToMs(this.authCfg.jwtRefreshExpiresIn, 7 * 86_400_000);

    await this.authRepo.createRefreshToken({
      userId,
      tokenHash: sha256Hex(pair.refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + refreshTtlMs),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return pair;
  }

  private async signTokens(
    userId: string,
    email: string,
    familyId: string,
  ): Promise<AuthTokenPair> {
    const accessPayload: JwtAccessPayload = {
      sub: userId,
      email,
      type: 'access',
    };
    const refreshPayload: JwtRefreshPayload = {
      sub: userId,
      familyId,
      jti: randomUUID(),
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.authCfg.jwtAccessSecret,
        expiresIn: this.authCfg.jwtAccessExpiresIn as never,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.authCfg.jwtRefreshSecret,
        expiresIn: this.authCfg.jwtRefreshExpiresIn as never,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      csrfToken: generateOpaqueToken(24),
    };
  }
}
