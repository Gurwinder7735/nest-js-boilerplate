import { Prisma } from '@prisma/client';
import { sha256Hex } from '@/common/utils/crypto.util';
import { DatabaseService } from '@/database/database.service';
import { AppLoggerService } from '@/infrastructure/logger/app-logger.service';
import { AuthRepository } from '@/modules/auth/repositories/auth.repository';
import { UsersRepository } from '@/modules/users/repositories/users.repository';
import { createTestUser, resetDatabase, seedRbacFixtures } from '../factories/user.factory';

describe('MongoDB + Prisma Integration (Transactions, RBAC, Constraints)', () => {
  let db: DatabaseService;
  let usersRepo: UsersRepository;
  let authRepo: AuthRepository;

  beforeAll(async () => {
    db = new DatabaseService(new AppLoggerService());
    await db.onModuleInit();
    usersRepo = new UsersRepository(db);
    authRepo = new AuthRepository(db);
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  afterAll(async () => {
    await resetDatabase(db);
    await db.onModuleDestroy();
  });

  it('persists users, enforces unique email P2002, and supports pagination + search', async () => {
    const { userRole } = await seedRbacFixtures(db);
    await createTestUser(db, {
      email: 'alice@example.com',
      firstName: 'Alice',
      roleIds: [userRole.id],
    });
    await createTestUser(db, {
      email: 'bob@example.com',
      firstName: 'Bob',
      roleIds: [userRole.id],
    });

    await expect(
      createTestUser(db, { email: 'alice@example.com', roleIds: [userRole.id] }),
    ).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);

    const searchRes = await usersRepo.findManyPaginated({
      page: 1,
      limit: 10,
      search: 'alice',
      sortOrder: 'asc' as never,
    });
    expect(searchRes.total).toBe(1);
    expect(searchRes.items[0]?.email).toBe('alice@example.com');
    expect(searchRes.items[0]?.roles[0]?.permissions.length).toBeGreaterThan(0);
  });

  it('rotates refresh tokens atomically inside a MongoDB replica-set transaction', async () => {
    const { userRole } = await seedRbacFixtures(db);
    const user = await createTestUser(db, {
      email: 'tx@example.com',
      roleIds: [userRole.id],
    });

    const initialHash = sha256Hex('token-1');
    const rotatedHash = sha256Hex('token-2');

    const first = await authRepo.createRefreshToken({
      userId: user.id,
      tokenHash: initialHash,
      familyId: 'fam-tx',
      expiresAt: new Date(Date.now() + 60_000),
    });

    await authRepo.rotateRefreshToken({
      currentTokenId: first.id,
      newTokenHash: rotatedHash,
      userId: user.id,
      familyId: 'fam-tx',
      expiresAt: new Date(Date.now() + 60_000),
    });

    const oldRecord = await authRepo.findRefreshTokenByHash(initialHash);
    const newRecord = await authRepo.findRefreshTokenByHash(rotatedHash);

    expect(oldRecord?.revokedAt).not.toBeNull();
    expect(oldRecord?.replacedByTokenHash).toBe(rotatedHash);
    expect(newRecord?.revokedAt).toBeNull();
    expect(newRecord?.familyId).toBe('fam-tx');
  });
});
