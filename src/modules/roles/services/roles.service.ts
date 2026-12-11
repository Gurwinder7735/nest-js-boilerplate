import { BadRequestException, Injectable } from '@nestjs/common';
import { ErrorCode } from '@/common/enums/error-code.enum';
import {
  BusinessConflictException,
  EntityNotFoundException,
} from '@/common/exceptions/app.exception';
import type { CreateRoleDto } from '../dto/create-role.dto';
import type { UpdateRoleDto } from '../dto/update-role.dto';
import { RolesRepository } from '../repositories/roles.repository';

@Injectable()
export class RolesService {
  constructor(private readonly rolesRepo: RolesRepository) {}

  async findAll() {
    return this.rolesRepo.findAll();
  }

  async findById(id: string) {
    const role = await this.rolesRepo.findById(id);
    if (!role) {
      throw new EntityNotFoundException('Role', id);
    }
    return role;
  }

  async findByName(name: string) {
    return this.rolesRepo.findByName(name);
  }

  async create(dto: CreateRoleDto) {
    const normalizedName = dto.name.trim().toLowerCase();
    const existing = await this.rolesRepo.findByName(normalizedName);
    if (existing) {
      throw new BusinessConflictException(`Role "${normalizedName}" already exists`);
    }

    if (dto.permissionIds && dto.permissionIds.length > 0) {
      await this.assertPermissionsExist(dto.permissionIds);
    }

    return this.rolesRepo.create({
      name: normalizedName,
      description: dto.description,
      permissionIds: dto.permissionIds,
    });
  }

  async update(id: string, dto: UpdateRoleDto) {
    const role = await this.findById(id);
    if (role.isSystem && dto.name && dto.name.trim().toLowerCase() !== role.name) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: 'System role names cannot be renamed',
      });
    }

    if (dto.permissionIds && dto.permissionIds.length > 0) {
      await this.assertPermissionsExist(dto.permissionIds);
    }

    return this.rolesRepo.update(id, {
      ...(dto.name ? { name: dto.name.trim().toLowerCase() } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.permissionIds !== undefined ? { permissionIds: dto.permissionIds } : {}),
    });
  }

  async remove(id: string) {
    const role = await this.findById(id);
    if (role.isSystem) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: 'System roles cannot be deleted',
      });
    }
    await this.rolesRepo.delete(id);
    return { deleted: true };
  }

  private async assertPermissionsExist(permissionIds: string[]): Promise<void> {
    const foundCount = await this.rolesRepo.countPermissionsByIds(permissionIds);
    if (foundCount !== permissionIds.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'One or more permission IDs are invalid',
      });
    }
  }
}
