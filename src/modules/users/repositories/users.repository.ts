import { Injectable } from '@nestjs/common';
import type { Permission, Prisma, Role, User } from '@prisma/client';
import { getSkipTake } from '@/common/utils/pagination.util';
import { DatabaseService } from '@/database/database.service';
import type { QueryUsersDto } from '../dto/update-user.dto';

export type RoleWithPermissions = Role & {
  permissions: Permission[];
};

export type UserWithRolesAndPermissions = User & {
  roles: RoleWithPermissions[];
};

const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'updatedAt', 'email', 'firstName', 'lastName']);

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: string): Promise<UserWithRolesAndPermissions | null> {
    const user = await this.db.user.findFirst({
      where: { id, deletedAt: null },
    });
    if (!user) return null;
    const [hydrated] = await this.hydrateUsers([user]);
    return hydrated ?? { ...user, roles: [] };
  }

  async findByEmail(email: string): Promise<UserWithRolesAndPermissions | null> {
    const user = await this.db.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null },
    });
    if (!user) return null;
    const [hydrated] = await this.hydrateUsers([user]);
    return hydrated ?? { ...user, roles: [] };
  }

  async findManyPaginated(query: QueryUsersDto) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.roleId ? { roleIds: { has: query.roleId } } : {}),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: 'insensitive' } },
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const sortField =
      query.sortBy && ALLOWED_SORT_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
    const { skip, take } = getSkipTake(query.page, query.limit);

    const [rawItems, total] = await Promise.all([
      this.db.user.findMany({
        where,
        orderBy: { [sortField]: query.sortOrder },
        skip,
        take,
      }),
      this.db.user.count({ where }),
    ]);

    const items = await this.hydrateUsers(rawItems);
    return { items, total };
  }

  async create(data: {
    email: string;
    passwordHash: string;
    firstName?: string;
    lastName?: string;
    isActive?: boolean;
    isEmailVerified?: boolean;
    roleIds: string[];
  }): Promise<UserWithRolesAndPermissions> {
    const created = await this.db.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash: data.passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        isActive: data.isActive ?? true,
        isEmailVerified: data.isEmailVerified ?? false,
        roleIds: data.roleIds,
      },
    });
    const [hydrated] = await this.hydrateUsers([created]);
    return hydrated ?? { ...created, roles: [] };
  }

  async update(
    id: string,
    data: {
      firstName?: string | null;
      lastName?: string | null;
      isActive?: boolean;
      isEmailVerified?: boolean;
      passwordHash?: string;
      lastLoginAt?: Date;
      roleIds?: string[];
    },
  ): Promise<UserWithRolesAndPermissions> {
    const updated = await this.db.user.update({
      where: { id },
      data,
    });
    const [hydrated] = await this.hydrateUsers([updated]);
    return hydrated ?? { ...updated, roles: [] };
  }

  softDelete(id: string) {
    return this.db.user.update({
      where: { id },
      data: {
        isActive: false,
        deletedAt: new Date(),
      },
    });
  }

  private async hydrateUsers(users: User[]): Promise<UserWithRolesAndPermissions[]> {
    if (users.length === 0) return [];

    const roleIds = Array.from(new Set(users.flatMap((u) => u.roleIds)));
    if (roleIds.length === 0) {
      return users.map((u) => ({ ...u, roles: [] }));
    }

    const roles = await this.db.role.findMany({
      where: { id: { in: roleIds } },
    });
    const permissionIds = Array.from(new Set(roles.flatMap((r) => r.permissionIds)));
    const permissions =
      permissionIds.length > 0
        ? await this.db.permission.findMany({
            where: { id: { in: permissionIds } },
          })
        : [];

    const permissionMap = new Map(permissions.map((p) => [p.id, p]));
    const roleMap = new Map<string, RoleWithPermissions>(
      roles.map((role) => [
        role.id,
        {
          ...role,
          permissions: role.permissionIds
            .map((pid) => permissionMap.get(pid))
            .filter((p): p is Permission => Boolean(p)),
        },
      ]),
    );

    return users.map((user) => ({
      ...user,
      roles: user.roleIds
        .map((rid) => roleMap.get(rid))
        .filter((r): r is RoleWithPermissions => Boolean(r)),
    }));
  }
}
