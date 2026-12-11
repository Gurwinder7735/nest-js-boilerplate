import { BadRequestException } from '@nestjs/common';
import { BusinessConflictException } from '@/common/exceptions/app.exception';
import type { RolesRepository } from '../repositories/roles.repository';
import { RolesService } from '../services/roles.service';

describe('RolesService', () => {
  let repo: jest.Mocked<RolesRepository>;
  let service: RolesService;

  beforeEach(() => {
    repo = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({
        id: '507f1f77bcf86cd799439011',
        name: 'admin',
        isSystem: true,
        permissions: [],
      }),
      findByName: jest.fn().mockResolvedValue(null),
      countPermissionsByIds: jest.fn().mockResolvedValue(1),
      create: jest.fn().mockResolvedValue({ id: 'r1', name: 'editor' }),
      update: jest.fn(),
      delete: jest.fn(),
    } as unknown as jest.Mocked<RolesRepository>;
    service = new RolesService(repo);
  });

  it('creates custom roles and rejects duplicates or invalid permissions', async () => {
    const created = await service.create({
      name: 'Editor',
      permissionIds: ['507f1f77bcf86cd799439022'],
    });
    expect(created.name).toBe('editor');

    repo.findByName.mockResolvedValueOnce({ id: 'r1' } as never);
    await expect(service.create({ name: 'editor' })).rejects.toBeInstanceOf(
      BusinessConflictException,
    );

    repo.countPermissionsByIds.mockResolvedValueOnce(0);
    await expect(
      service.create({ name: 'qa', permissionIds: ['507f1f77bcf86cd799439099'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents renaming or deleting system roles', async () => {
    await expect(
      service.update('507f1f77bcf86cd799439011', { name: 'superadmin' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.remove('507f1f77bcf86cd799439011')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('finds, updates, and deletes non-system roles and throws on missing role', async () => {
    repo.findAll.mockResolvedValue([{ id: 'r1', name: 'editor' }] as never);
    expect(await service.findAll()).toHaveLength(1);

    repo.findByName.mockResolvedValueOnce({ id: 'r1', name: 'editor' } as never);
    expect((await service.findByName('editor'))?.name).toBe('editor');

    repo.findById.mockResolvedValueOnce(null);
    await expect(service.findById('missing')).rejects.toThrow(/not found/i);

    repo.findById.mockResolvedValue({
      id: 'r2',
      name: 'editor',
      isSystem: false,
      permissions: [],
    } as never);
    repo.update.mockResolvedValue({ id: 'r2', name: 'reviewer' } as never);

    const updated = await service.update('r2', {
      name: 'Reviewer',
      description: 'Reviews content',
      permissionIds: ['p1'],
    });
    expect(updated.name).toBe('reviewer');
    expect(await service.remove('r2')).toEqual({ deleted: true });
  });
});
