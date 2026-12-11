import { Injectable } from '@nestjs/common';
import type { Permission, Role } from '@prisma/client';
import { DatabaseService } from '@/database/database.service';

export type RoleWithPermissions = Role & {
  permissions: Permission[];
};

@Injectable()
export class RolesRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<RoleWithPermissions[]> {
    const roles = await this.db.role.findMany({
      orderBy: { name: 'asc' },
    });
    return this.hydrateRoles(roles);
  }

  async findById(id: string): Promise<RoleWithPermissions | null> {
    const role = await this.db.role.findUnique({ where: { id } });
    if (!role) return null;
    const [hydrated] = await this.hydrateRoles([role]);
    return hydrated ?? { ...role, permissions: [] };
  }

  async findByName(name: string): Promise<RoleWithPermissions | null> {
    const role = await this.db.role.findUnique({ where: { name } });
    if (!role) return null;
    const [hydrated] = await this.hydrateRoles([role]);
    return hydrated ?? { ...role, permissions: [] };
  }

  findManyByIds(ids: string[]) {
    return this.db.role.findMany({
      where: { id: { in: ids } },
    });
  }

  countPermissionsByIds(ids: string[]) {
    return this.db.permission.count({
      where: { id: { in: ids } },
    });
  }

  async create(data: { name: string; description?: string; permissionIds?: string[] }) {
    const created = await this.db.role.create({
      data: {
        name: data.name,
        description: data.description,
        permissionIds: data.permissionIds ?? [],
      },
    });
    const [hydrated] = await this.hydrateRoles([created]);
    return hydrated ?? { ...created, permissions: [] };
  }

  async update(
    id: string,
    data: { name?: string; description?: string; permissionIds?: string[] },
  ) {
    const updated = await this.db.role.update({
      where: { id },
      data,
    });
    const [hydrated] = await this.hydrateRoles([updated]);
    return hydrated ?? { ...updated, permissions: [] };
  }

  delete(id: string) {
    return this.db.role.delete({ where: { id } });
  }

  private async hydrateRoles(roles: Role[]): Promise<RoleWithPermissions[]> {
    if (roles.length === 0) return [];
    const permissionIds = Array.from(new Set(roles.flatMap((r) => r.permissionIds)));
    if (permissionIds.length === 0) {
      return roles.map((r) => ({ ...r, permissions: [] }));
    }

    const permissions = await this.db.permission.findMany({
      where: { id: { in: permissionIds } },
    });
    const permissionMap = new Map(permissions.map((p) => [p.id, p]));

    return roles.map((role) => ({
      ...role,
      permissions: role.permissionIds
        .map((pid) => permissionMap.get(pid))
        .filter((p): p is Permission => Boolean(p)),
    }));
  }
}
