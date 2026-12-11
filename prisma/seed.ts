import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const DEFAULT_PERMISSIONS = [
  { key: 'users.read', module: 'users', description: 'View users and profiles' },
  { key: 'users.create', module: 'users', description: 'Create new users' },
  { key: 'users.update', module: 'users', description: 'Update user details and status' },
  { key: 'users.delete', module: 'users', description: 'Soft-delete users' },
  { key: 'roles.read', module: 'roles', description: 'View roles and assigned permissions' },
  { key: 'roles.manage', module: 'roles', description: 'Create, update, and assign roles' },
  { key: 'permissions.read', module: 'permissions', description: 'View system permissions' },
  { key: 'files.upload', module: 'files', description: 'Upload and manage stored files' },
  { key: 'jobs.manage', module: 'jobs', description: 'Enqueue and inspect background jobs' },
] as const;

async function upsertPermission(perm: (typeof DEFAULT_PERMISSIONS)[number]) {
  const existing = await prisma.permission.findUnique({ where: { key: perm.key } });
  if (existing) {
    return prisma.permission.update({
      where: { id: existing.id },
      data: { module: perm.module, description: perm.description },
    });
  }
  return prisma.permission.create({
    data: { key: perm.key, module: perm.module, description: perm.description },
  });
}

async function upsertRole(params: {
  name: string;
  description: string;
  isSystem: boolean;
  permissionIds: string[];
}) {
  const existing = await prisma.role.findUnique({ where: { name: params.name } });
  if (existing) {
    return prisma.role.update({
      where: { id: existing.id },
      data: {
        description: params.description,
        isSystem: params.isSystem,
        permissionIds: params.permissionIds,
      },
    });
  }
  return prisma.role.create({
    data: params,
  });
}

async function main() {
  const permissionRecords = await Promise.all(DEFAULT_PERMISSIONS.map(upsertPermission));

  const permissionIdByKey = new Map(permissionRecords.map((p) => [p.key, p.id]));
  const allPermissionIds = permissionRecords.map((p) => p.id);

  const adminRole = await upsertRole({
    name: 'admin',
    description: 'Full system administrator',
    isSystem: true,
    permissionIds: allPermissionIds,
  });

  const managerPermIds = ['users.read', 'users.update', 'roles.read', 'files.upload', 'jobs.manage']
    .map((k) => permissionIdByKey.get(k))
    .filter((id): id is string => Boolean(id));

  await upsertRole({
    name: 'manager',
    description: 'Operational manager',
    isSystem: true,
    permissionIds: managerPermIds,
  });

  const userPermIds = ['files.upload']
    .map((k) => permissionIdByKey.get(k))
    .filter((id): id is string => Boolean(id));

  await upsertRole({
    name: 'user',
    description: 'Standard authenticated user',
    isSystem: true,
    permissionIds: userPermIds,
  });

  const seedAdminEmail = process.env.SEED_ADMIN_EMAIL;
  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (seedAdminEmail && seedAdminPassword && process.env.NODE_ENV !== 'production') {
    const existingAdmin = await prisma.user.findUnique({
      where: { email: seedAdminEmail.toLowerCase() },
    });

    if (!existingAdmin) {
      const passwordHash = await argon2.hash(seedAdminPassword, { type: argon2.argon2id });
      await prisma.user.create({
        data: {
          email: seedAdminEmail.toLowerCase(),
          passwordHash,
          firstName: 'System',
          lastName: 'Admin',
          isActive: true,
          isEmailVerified: true,
          roleIds: [adminRole.id],
        },
      });
    }
  }
}

main()
  .catch((err) => {
    console.error('Database seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
