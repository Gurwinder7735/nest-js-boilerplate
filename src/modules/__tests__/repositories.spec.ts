import { AuthActionTokenType } from '@prisma/client';
import type { DatabaseService } from '@/database/database.service';
import { AuthRepository } from '@/modules/auth/repositories/auth.repository';
import { RolesRepository } from '@/modules/roles/repositories/roles.repository';
import { UsersRepository } from '@/modules/users/repositories/users.repository';

describe('Repositories', () => {
  it('UsersRepository executes Prisma find, paginated queries, create, update, softDelete', async () => {
    const db = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'u1', roleIds: ['r1'] }),
        findMany: jest.fn().mockResolvedValue([{ id: 'u1', roleIds: ['r1'] }]),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockResolvedValue({ id: 'u1', roleIds: ['r1'] }),
        update: jest.fn().mockResolvedValue({ id: 'u1', roleIds: ['r1'] }),
      },
      role: {
        findMany: jest.fn().mockResolvedValue([{ id: 'r1', name: 'user', permissionIds: ['p1'] }]),
      },
      permission: {
        findMany: jest.fn().mockResolvedValue([{ id: 'p1', key: 'files.upload' }]),
      },
    } as unknown as DatabaseService;

    const repo = new UsersRepository(db);
    await repo.findById('u1');
    await repo.findByEmail('ADA@EXAMPLE.COM');
    const page = await repo.findManyPaginated({
      page: 1,
      limit: 10,
      search: 'ada',
      isActive: true,
      roleId: 'r1',
      sortBy: 'email',
      sortOrder: 'asc' as never,
    });
    expect(page.total).toBe(1);
    await repo.create({
      email: 'ADA@EXAMPLE.COM',
      passwordHash: 'h',
      roleIds: ['r1'],
    });
    await repo.update('u1', { firstName: 'Ada' });
    await repo.softDelete('u1');
  });

  it('RolesRepository & AuthRepository execute Prisma CRUD and transactions', async () => {
    const tx = {
      refreshToken: {
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({ id: 'rt2' }),
      },
    };
    const db = {
      role: {
        findMany: jest.fn().mockResolvedValue([{ id: 'r1', permissionIds: ['p1'] }]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'r1', permissionIds: ['p1'] }),
        update: jest.fn().mockResolvedValue({ id: 'r1', permissionIds: ['p1'] }),
        delete: jest.fn().mockResolvedValue({ id: 'r1' }),
      },
      permission: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([{ id: 'p1', key: 'users.read' }]),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt1' }),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      authActionToken: {
        create: jest.fn().mockResolvedValue({ id: 'at1' }),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({ id: 'at1' }),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as DatabaseService;

    const rolesRepo = new RolesRepository(db);
    await rolesRepo.findAll();
    await rolesRepo.findById('r1');
    await rolesRepo.findByName('admin');
    await rolesRepo.findManyByIds(['r1']);
    await rolesRepo.countPermissionsByIds(['p1']);
    await rolesRepo.create({ name: 'qa' });
    await rolesRepo.update('r1', { description: 'QA' });
    await rolesRepo.delete('r1');

    const authRepo = new AuthRepository(db);
    await authRepo.createRefreshToken({
      userId: 'u1',
      tokenHash: 'h1',
      familyId: 'f1',
      expiresAt: new Date(),
    });
    await authRepo.findRefreshTokenByHash('h1');
    await authRepo.rotateRefreshToken({
      currentTokenId: 'rt1',
      newTokenHash: 'h2',
      userId: 'u1',
      familyId: 'f1',
      expiresAt: new Date(),
    });
    await authRepo.revokeRefreshTokenByHash('h2');
    await authRepo.revokeTokenFamily('f1');
    await authRepo.revokeAllUserRefreshTokens('u1');
    await authRepo.listActiveSessions('u1');
    await authRepo.revokeSessionById('u1', 'rt1');
    await authRepo.createActionToken({
      userId: 'u1',
      tokenHash: 'th',
      type: AuthActionTokenType.EMAIL_VERIFICATION,
      expiresAt: new Date(),
    });
    await authRepo.findValidActionToken('th', AuthActionTokenType.EMAIL_VERIFICATION);
    await authRepo.markActionTokenUsed('at1');
  });
});
