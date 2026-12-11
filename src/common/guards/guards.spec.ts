import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PermissionsGuard } from './permissions.guard';
import { RolesGuard } from './roles.guard';

function mockContext(user?: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('Guards', () => {
  it('JwtAuthGuard bypasses @Public routes and distinguishes expired tokens', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;

    const guard = new JwtAuthGuard(reflector);
    expect(guard.canActivate(mockContext())).toBe(true);

    expect(() => guard.handleRequest(null, false, { name: 'TokenExpiredError' })).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.handleRequest(null, false, undefined)).toThrow(UnauthorizedException);
    expect(guard.handleRequest(null, { id: 'u1' }, undefined)).toEqual({ id: 'u1' });
  });

  it('RolesGuard allows matching roles and forbids mismatches', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['admin', 'manager']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(mockContext({ roles: ['manager'] }))).toBe(true);
    expect(() => guard.canActivate(mockContext({ roles: ['user'] }))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(mockContext(undefined))).toThrow(ForbiddenException);
  });

  it('PermissionsGuard requires all specified permissions', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['users.read', 'users.update']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(
      guard.canActivate(mockContext({ permissions: ['users.read', 'users.update', 'roles.read'] })),
    ).toBe(true);
    expect(() => guard.canActivate(mockContext({ permissions: ['users.read'] }))).toThrow(
      ForbiddenException,
    );
  });
});
