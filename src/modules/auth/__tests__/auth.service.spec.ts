import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { BusinessConflictException } from '@/common/exceptions/app.exception';
import { sha256Hex } from '@/common/utils/crypto.util';
import type { EmailService } from '@/infrastructure/email/email.service';
import type { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import type { QueueService } from '@/infrastructure/queue/queue.service';
import type { RolesRepository } from '@/modules/roles/repositories/roles.repository';
import type { UsersRepository } from '@/modules/users/repositories/users.repository';
import type { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from '../services/auth.service';

describe('AuthService', () => {
  const jwtService = new JwtService();
  const authCfg = {
    jwtAccessSecret: 'access-secret-for-unit-tests-at-least-32',
    jwtRefreshSecret: 'refresh-secret-for-unit-tests-at-least-32',
    jwtAccessExpiresIn: '15m',
    jwtRefreshExpiresIn: '7d',
    cookieSecure: false,
    cookieSameSite: 'lax' as const,
  };
  const appCfg = {
    nodeEnv: 'test',
    isProduction: false,
    port: 4000,
    apiPrefix: 'api/v1',
    name: 'Test API',
    url: 'http://localhost:4000',
    corsOrigins: ['http://localhost:3000'],
    swaggerEnabled: false,
    requestTimeoutMs: 15000,
    bodyLimit: '1mb',
    logLevel: 'silent',
    throttleTtlMs: 60000,
    throttleLimit: 100,
    authThrottleLimit: 10,
  };

  let usersRepo: jest.Mocked<UsersRepository>;
  let rolesRepo: jest.Mocked<RolesRepository>;
  let authRepo: jest.Mocked<AuthRepository>;
  let emailService: jest.Mocked<EmailService>;
  let queueService: jest.Mocked<QueueService>;
  let logger: jest.Mocked<AppLoggerService>;
  let service: AuthService;

  const baseUserRecord = {
    id: '507f1f77bcf86cd799439011',
    email: 'ada@example.com',
    passwordHash: '',
    firstName: 'Ada',
    lastName: 'Lovelace',
    isActive: true,
    isEmailVerified: false,
    lastLoginAt: null,
    deletedAt: null,
    roleIds: ['507f1f77bcf86cd799439022'],
    createdAt: new Date(),
    updatedAt: new Date(),
    roles: [
      {
        id: '507f1f77bcf86cd799439022',
        name: 'user',
        description: 'Standard user',
        isSystem: true,
        permissionIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        permissions: [
          {
            id: '507f1f77bcf86cd799439033',
            key: 'files.upload',
            module: 'files',
            description: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      },
    ],
  };

  beforeEach(async () => {
    baseUserRecord.passwordHash = await argon2.hash('StrongPass123!', { type: argon2.argon2id });
    usersRepo = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findManyPaginated: jest.fn(),
      softDelete: jest.fn(),
    } as unknown as jest.Mocked<UsersRepository>;
    rolesRepo = {
      findByName: jest.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439022', name: 'user' }),
    } as unknown as jest.Mocked<RolesRepository>;
    authRepo = {
      createRefreshToken: jest.fn(),
      findRefreshTokenByHash: jest.fn(),
      rotateRefreshToken: jest.fn(),
      revokeRefreshTokenByHash: jest.fn(),
      revokeTokenFamily: jest.fn(),
      revokeAllUserRefreshTokens: jest.fn(),
      listActiveSessions: jest.fn(),
      revokeSessionById: jest.fn(),
      createActionToken: jest.fn(),
      findValidActionToken: jest.fn(),
      markActionTokenUsed: jest.fn(),
    } as unknown as jest.Mocked<AuthRepository>;
    emailService = {
      sendVerificationEmail: jest.fn(),
      sendPasswordResetEmail: jest.fn(),
    } as unknown as jest.Mocked<EmailService>;
    queueService = {
      enqueueBackgroundJob: jest.fn(),
    } as unknown as jest.Mocked<QueueService>;
    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as jest.Mocked<AppLoggerService>;

    service = new AuthService(
      usersRepo,
      rolesRepo,
      authRepo,
      jwtService,
      authCfg,
      appCfg,
      emailService,
      queueService,
      logger,
    );
  });

  it('registers a user, hashes password with Argon2, sends verification email, and issues tokens', async () => {
    usersRepo.findByEmail.mockResolvedValue(null);
    usersRepo.create.mockResolvedValue(baseUserRecord);

    const result = await service.register({
      email: 'ada@example.com',
      password: 'StrongPass123!',
      firstName: 'Ada',
    });

    expect(result.user.email).toBe('ada@example.com');
    expect(result.user.permissions).toEqual(['files.upload']);
    expect(result.tokens.accessToken).toBeTruthy();
    expect(authRepo.createRefreshToken).toHaveBeenCalledTimes(1);
    expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
    expect(queueService.enqueueBackgroundJob).toHaveBeenCalledTimes(1);
  });

  it('authenticates valid credentials and rejects wrong passwords or inactive accounts', async () => {
    usersRepo.findByEmail.mockResolvedValue(baseUserRecord);

    const ok = await service.login({ email: 'ada@example.com', password: 'StrongPass123!' });
    expect(ok.user.id).toBe(baseUserRecord.id);

    await expect(
      service.login({ email: 'ada@example.com', password: 'WrongPassword!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    usersRepo.findByEmail.mockResolvedValue({ ...baseUserRecord, isActive: false });
    await expect(
      service.login({ email: 'ada@example.com', password: 'StrongPass123!' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rotates refresh tokens and revokes the entire token family on reuse detection', async () => {
    usersRepo.findByEmail.mockResolvedValue(baseUserRecord);
    usersRepo.findById.mockResolvedValue(baseUserRecord);
    const loginRes = await service.login({ email: 'ada@example.com', password: 'StrongPass123!' });

    // Valid unrevoked stored refresh token
    authRepo.findRefreshTokenByHash.mockResolvedValueOnce({
      id: 'rt-1',
      userId: baseUserRecord.id,
      tokenHash: sha256Hex(loginRes.tokens.refreshToken),
      familyId: 'fam-1',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      replacedByTokenHash: null,
      ipAddress: null,
      userAgent: null,
      createdAt: new Date(),
    });

    const rotated = await service.refreshTokens(loginRes.tokens.refreshToken);
    expect(rotated.refreshToken).not.toBe(loginRes.tokens.refreshToken);
    expect(authRepo.rotateRefreshToken).toHaveBeenCalledTimes(1);

    // Re-presenting an already-revoked token triggers family revocation!
    authRepo.findRefreshTokenByHash.mockResolvedValueOnce({
      id: 'rt-1',
      userId: baseUserRecord.id,
      tokenHash: sha256Hex(loginRes.tokens.refreshToken),
      familyId: 'fam-1',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      replacedByTokenHash: 'new-hash',
      ipAddress: null,
      userAgent: null,
      createdAt: new Date(),
    });

    await expect(service.refreshTokens(loginRes.tokens.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(authRepo.revokeTokenFamily).toHaveBeenCalledWith('fam-1');
  });

  it('resets password and revokes all user refresh tokens', async () => {
    authRepo.findValidActionToken.mockResolvedValue({
      id: 'at-1',
      userId: baseUserRecord.id,
      tokenHash: 'hash',
      type: 'PASSWORD_RESET',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      createdAt: new Date(),
    });

    await service.resetPassword({ token: 'a'.repeat(32), newPassword: 'NewStrongPassword1!' });

    expect(usersRepo.update).toHaveBeenCalledWith(
      baseUserRecord.id,
      expect.objectContaining({ passwordHash: expect.any(String) }),
    );
    expect(authRepo.markActionTokenUsed).toHaveBeenCalledWith('at-1');
    expect(authRepo.revokeAllUserRefreshTokens).toHaveBeenCalledWith(baseUserRecord.id);
  });

  it('handles logout, session listing/revocation, forgotPassword, verifyEmail, and resendVerification', async () => {
    usersRepo.findByEmail.mockResolvedValue(baseUserRecord);
    usersRepo.findById.mockResolvedValue(baseUserRecord);
    authRepo.listActiveSessions.mockResolvedValue([]);
    authRepo.findValidActionToken.mockResolvedValue({
      id: 'ev-1',
      userId: baseUserRecord.id,
      tokenHash: 'h',
      type: 'EMAIL_VERIFICATION',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      createdAt: new Date(),
    });

    await service.logout('raw-refresh');
    await service.logout(undefined, baseUserRecord.id, true);
    expect(await service.getActiveSessions(baseUserRecord.id)).toEqual([]);
    expect(await service.revokeSession(baseUserRecord.id, 'rt-1')).toEqual({ revoked: true });

    await service.forgotPassword('ada@example.com');
    await service.verifyEmail('raw-verify');
    await service.resendVerification(baseUserRecord.id);

    expect(authRepo.revokeRefreshTokenByHash).toHaveBeenCalled();
    expect(authRepo.revokeAllUserRefreshTokens).toHaveBeenCalledWith(baseUserRecord.id);
    expect(emailService.sendPasswordResetEmail).toHaveBeenCalled();
    expect(usersRepo.update).toHaveBeenCalledWith(baseUserRecord.id, { isEmailVerified: true });
  });

  it('rejects duplicate registration, invalid refresh/reset/verify tokens, and no-ops unknown forgotPassword emails', async () => {
    usersRepo.findByEmail.mockResolvedValueOnce(baseUserRecord);
    await expect(
      service.register({ email: 'ada@example.com', password: 'StrongPass123!' }),
    ).rejects.toBeInstanceOf(BusinessConflictException);

    usersRepo.findByEmail.mockResolvedValueOnce(null);
    await service.forgotPassword('missing@example.com');
    expect(emailService.sendPasswordResetEmail).not.toHaveBeenCalled();

    authRepo.findValidActionToken.mockResolvedValueOnce(null);
    await expect(
      service.resetPassword({ token: 'bad'.repeat(11), newPassword: 'NewStrongPassword1!' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    authRepo.findValidActionToken.mockResolvedValueOnce(null);
    await expect(service.verifyEmail('bad-verify')).rejects.toBeInstanceOf(BadRequestException);

    usersRepo.findById.mockResolvedValueOnce({ ...baseUserRecord, isEmailVerified: true });
    await service.resendVerification(baseUserRecord.id);
    expect(authRepo.createActionToken).not.toHaveBeenCalled();
  });
});
