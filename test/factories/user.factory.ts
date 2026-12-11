import type { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { DEFAULT_TEST_PERMISSIONS, TEST_PASSWORD } from '../fixtures/auth.fixtures';

export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.authActionToken.deleteMany({});
  await prisma.refreshToken.deleteMany({});
  await prisma.storedFile.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.role.deleteMany({});
  await prisma.permission.deleteMany({});
}

export async function seedRbacFixtures(prisma: PrismaClient) {
  const permissions = await Promise.all(
    DEFAULT_TEST_PERMISSIONS.map((perm) =>
      prisma.permission.create({
        data: { key: perm.key, module: perm.module, description: perm.description },
      }),
    ),
  );

  const adminRole = await prisma.role.create({
    data: {
      name: 'admin',
      description: 'Administrator',
      isSystem: true,
      permissionIds: permissions.map((p) => p.id),
    },
  });

  const userPerm = permissions.find((p) => p.key === 'files.upload');
  const userRole = await prisma.role.create({
    data: {
      name: 'user',
      description: 'Standard user',
      isSystem: true,
      permissionIds: userPerm ? [userPerm.id] : [],
    },
  });

  return { permissions, adminRole, userRole };
}

export async function createTestUser(
  prisma: PrismaClient,
  params: {
    email: string;
    password?: string;
    firstName?: string;
    lastName?: string;
    roleIds?: string[];
    isActive?: boolean;
  },
) {
  const passwordHash = await argon2.hash(params.password ?? TEST_PASSWORD, {
    type: argon2.argon2id,
  });

  return prisma.user.create({
    data: {
      email: params.email.toLowerCase(),
      passwordHash,
      firstName: params.firstName ?? 'Test',
      lastName: params.lastName ?? 'User',
      isActive: params.isActive ?? true,
      isEmailVerified: true,
      roleIds: params.roleIds ?? [],
    },
  });
}
