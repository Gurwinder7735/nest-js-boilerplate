import { BadRequestException, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { ErrorCode } from '@/common/enums/error-code.enum';
import {
  BusinessConflictException,
  EntityNotFoundException,
} from '@/common/exceptions/app.exception';
import type { AuthenticatedUser } from '@/common/interfaces/authenticated-user.interface';
import { buildPaginationMeta } from '@/common/utils/pagination.util';
import { RolesRepository } from '@/modules/roles/repositories/roles.repository';
import type { CreateUserDto } from '../dto/create-user.dto';
import type { QueryUsersDto, UpdateProfileDto, UpdateUserDto } from '../dto/update-user.dto';
import {
  UsersRepository,
  type UserWithRolesAndPermissions,
} from '../repositories/users.repository';

export interface SafeUserDto extends AuthenticatedUser {
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export function mapUserToAuthenticatedUser(user: UserWithRolesAndPermissions): AuthenticatedUser {
  const roles = user.roles.map((r) => r.name);
  const permissions = Array.from(
    new Set(user.roles.flatMap((r) => r.permissions.map((p) => p.key))),
  );
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: fullName || user.email,
    roles,
    permissions,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
    authMode: 'credentials',
  };
}

export function mapUserToSafeDto(user: UserWithRolesAndPermissions): SafeUserDto {
  return {
    ...mapUserToAuthenticatedUser(user),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly rolesRepo: RolesRepository,
  ) {}

  async findAll(query: QueryUsersDto) {
    const { items, total } = await this.usersRepo.findManyPaginated(query);
    return {
      items: items.map(mapUserToSafeDto),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async findById(id: string): Promise<SafeUserDto> {
    const user = await this.usersRepo.findById(id);
    if (!user) {
      throw new EntityNotFoundException('User', id);
    }
    return mapUserToSafeDto(user);
  }

  async findAuthenticatedById(id: string): Promise<AuthenticatedUser | null> {
    const user = await this.usersRepo.findById(id);
    if (!user || !user.isActive) return null;
    return mapUserToAuthenticatedUser(user);
  }

  async create(dto: CreateUserDto): Promise<SafeUserDto> {
    const existing = await this.usersRepo.findByEmail(dto.email);
    if (existing) {
      throw new BusinessConflictException('A user with this email already exists');
    }

    const roleIds = await this.resolveRoleIds(dto.roleIds);
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.usersRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      isActive: dto.isActive ?? true,
      roleIds,
    });

    return mapUserToSafeDto(created);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<SafeUserDto> {
    await this.findById(userId);
    const updated = await this.usersRepo.update(userId, {
      ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
      ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
    });
    return mapUserToSafeDto(updated);
  }

  async updateUser(id: string, dto: UpdateUserDto): Promise<SafeUserDto> {
    await this.findById(id);
    const updated = await this.usersRepo.update(id, {
      ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
      ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });
    return mapUserToSafeDto(updated);
  }

  async setActiveStatus(id: string, isActive: boolean): Promise<SafeUserDto> {
    await this.findById(id);
    const updated = await this.usersRepo.update(id, { isActive });
    return mapUserToSafeDto(updated);
  }

  async assignRoles(id: string, roleIds: string[]): Promise<SafeUserDto> {
    await this.findById(id);
    const resolved = await this.resolveRoleIds(roleIds);
    const updated = await this.usersRepo.update(id, { roleIds: resolved });
    return mapUserToSafeDto(updated);
  }

  async softDelete(id: string): Promise<{ deleted: true }> {
    await this.findById(id);
    await this.usersRepo.softDelete(id);
    return { deleted: true };
  }

  private async resolveRoleIds(roleIds?: string[]): Promise<string[]> {
    if (roleIds && roleIds.length > 0) {
      const roles = await this.rolesRepo.findManyByIds(roleIds);
      if (roles.length !== roleIds.length) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'One or more role IDs do not exist',
        });
      }
      return roleIds;
    }

    const defaultRole = await this.rolesRepo.findByName('user');
    return defaultRole ? [defaultRole.id] : [];
  }
}
