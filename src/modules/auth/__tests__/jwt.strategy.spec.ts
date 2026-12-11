import { UnauthorizedException } from '@nestjs/common';
import type { UsersService } from '@/modules/users/services/users.service';
import { JwtStrategy } from '../strategies/jwt.strategy';

describe('JwtStrategy', () => {
  it('validates active access tokens and rejects invalid/inactive payloads', async () => {
    const usersService = {
      findAuthenticatedById: jest.fn().mockResolvedValue({
        id: 'u1',
        email: 'ada@example.com',
        roles: ['user'],
        permissions: [],
      }),
    } as unknown as UsersService;

    const strategy = new JwtStrategy(
      {
        jwtAccessSecret: 'a'.repeat(32),
        jwtRefreshSecret: 'b'.repeat(32),
        jwtAccessExpiresIn: '15m',
        jwtRefreshExpiresIn: '7d',
        cookieSecure: false,
        cookieSameSite: 'lax',
      },
      usersService,
    );

    const user = await strategy.validate({
      sub: 'u1',
      email: 'ada@example.com',
      type: 'access',
    });
    expect(user.id).toBe('u1');

    await expect(
      strategy.validate({ sub: 'u1', email: 'ada@example.com', type: 'refresh' as never }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    (usersService.findAuthenticatedById as jest.Mock).mockResolvedValueOnce(null);
    await expect(
      strategy.validate({ sub: 'u1', email: 'ada@example.com', type: 'access' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
