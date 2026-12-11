import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '@/common/interfaces/authenticated-user.interface';
import { AuthController } from '../controllers/auth.controller';
import type { AuthService } from '../services/auth.service';

describe('AuthController', () => {
  const tokens = { accessToken: 'acc', refreshToken: 'ref', csrfToken: 'csrf' };
  const user: AuthenticatedUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada Lovelace',
    roles: ['user'],
    permissions: [],
    isActive: true,
    isEmailVerified: true,
    authMode: 'credentials',
  };

  let authService: jest.Mocked<AuthService>;
  let controller: AuthController;
  let res: { cookie: jest.Mock; clearCookie: jest.Mock };
  let req: Request;

  beforeEach(() => {
    authService = {
      register: jest.fn().mockResolvedValue({ user, tokens }),
      login: jest.fn().mockResolvedValue({ user, tokens }),
      refreshTokens: jest.fn().mockResolvedValue(tokens),
      logout: jest.fn().mockResolvedValue(undefined),
      getActiveSessions: jest.fn().mockResolvedValue([]),
      revokeSession: jest.fn().mockResolvedValue({ revoked: true }),
      forgotPassword: jest.fn().mockResolvedValue(undefined),
      resetPassword: jest.fn().mockResolvedValue(undefined),
      verifyEmail: jest.fn().mockResolvedValue(undefined),
      resendVerification: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuthService>;

    controller = new AuthController(authService, {
      jwtAccessSecret: 'a'.repeat(32),
      jwtRefreshSecret: 'b'.repeat(32),
      jwtAccessExpiresIn: '15m',
      jwtRefreshExpiresIn: '7d',
      cookieSecure: false,
      cookieSameSite: 'lax',
    });

    res = { cookie: jest.fn(), clearCookie: jest.fn() };
    req = {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
      cookies: { refresh_token: 'cookie-ref' },
    } as unknown as Request;
  });

  it('handles register, login, refresh, logout, sessions, and verification endpoints', async () => {
    const reg = await controller.register(
      { email: 'ada@example.com', password: 'Password123!' },
      req,
      res as unknown as Response,
    );
    expect(reg.data.user.email).toBe('ada@example.com');
    expect(res.cookie).toHaveBeenCalledTimes(3);

    await controller.login(
      { email: 'ada@example.com', password: 'Password123!' },
      req,
      res as unknown as Response,
    );
    await controller.refresh({}, req, res as unknown as Response);
    expect(authService.refreshTokens).toHaveBeenCalledWith('cookie-ref', expect.any(Object));

    expect(controller.me(user).data.id).toBe(user.id);
    await controller.sessions(user.id);
    await controller.revokeSession(user.id, '507f1f77bcf86cd799439022');
    await controller.forgotPassword({ email: 'ada@example.com' });
    await controller.resetPassword({ token: 't'.repeat(32), newPassword: 'Password123!' });
    await controller.verifyEmail({ token: 't'.repeat(32) });
    await controller.resendVerification(user.id);

    await controller.logout({}, req as never, res as unknown as Response);
    expect(res.clearCookie).toHaveBeenCalledTimes(3);
  });
});
