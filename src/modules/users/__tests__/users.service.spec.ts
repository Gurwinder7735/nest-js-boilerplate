import { BadRequestException } from '@nestjs/common';
import {
  BusinessConflictException,
  EntityNotFoundException,
} from '@/common/exceptions/app.exception';
import type { RolesRepository } from '@/modules/roles/repositories/roles.repository';
import type { UsersRepository } from '../repositories/users.repository';
import { UsersService } from '../services/users.service';

describe('UsersService', () => {
  const sampleUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'ada@example.com',
    passwordHash: 'hashed',
    firstName: 'Ada',
    lastName: 'Lovelace',
    isActive: true,
    isEmailVerified: true,
    lastLoginAt: null,
    deletedAt: null,
    roleIds: ['507f1f77bcf86cd799439022'],
    createdAt: new Date(),
    updatedAt: new Date(),
    roles: [],
  };

  let usersRepo: jest.Mocked<UsersRepository>;
  let rolesRepo: jest.Mocked<RolesRepository>;
  let service: UsersService;

  beforeEach(() => {
    usersRepo = {
      findManyPaginated: jest.fn().mockResolvedValue({ items: [sampleUser], total: 1 }),
      findById: jest.fn().mockResolvedValue(sampleUser),
      findByEmail: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(sampleUser),
      update: jest.fn().mockResolvedValue(sampleUser),
      softDelete: jest.fn().mockResolvedValue(sampleUser),
    } as unknown as jest.Mocked<UsersRepository>;

    rolesRepo = {
      findByName: jest.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439022', name: 'user' }),
      findManyByIds: jest.fn().mockResolvedValue([{ id: '507f1f77bcf86cd799439022' }]),
    } as unknown as jest.Mocked<RolesRepository>;

    service = new UsersService(usersRepo, rolesRepo);
  });

  it('lists paginated users without exposing passwordHash', async () => {
    const res = await service.findAll({ page: 1, limit: 10, sortOrder: 'desc' as never });
    expect(res.meta.total).toBe(1);
    expect(res.items[0]).not.toHaveProperty('passwordHash');
    expect(res.items[0]?.displayName).toBe('Ada Lovelace');
  });

  it('throws EntityNotFoundException when user does not exist', async () => {
    usersRepo.findById.mockResolvedValueOnce(null);
    await expect(service.findById('507f1f77bcf86cd799439099')).rejects.toBeInstanceOf(
      EntityNotFoundException,
    );
  });

  it('throws BusinessConflictException on duplicate email and validates role IDs', async () => {
    usersRepo.findByEmail.mockResolvedValueOnce(sampleUser);
    await expect(
      service.create({ email: 'ada@example.com', password: 'Password123!' }),
    ).rejects.toBeInstanceOf(BusinessConflictException);

    rolesRepo.findManyByIds.mockResolvedValueOnce([]);
    await expect(
      service.assignRoles(sampleUser.id, ['507f1f77bcf86cd799439099']),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('activates, deactivates, updates profile/user, assigns valid roles, and soft-deletes users', async () => {
    await service.updateProfile(sampleUser.id, { firstName: 'Grace', lastName: 'Hopper' });
    await service.updateUser(sampleUser.id, {
      firstName: 'Ada',
      lastName: 'Byron',
      isActive: true,
    });
    await service.assignRoles(sampleUser.id, ['507f1f77bcf86cd799439022']);
    await service.setActiveStatus(sampleUser.id, false);
    await service.softDelete(sampleUser.id);
    const created = await service.create({
      email: 'new@example.com',
      password: 'Password123!',
    });

    expect(created.email).toBe('ada@example.com');
    expect(usersRepo.update).toHaveBeenCalledWith(sampleUser.id, {
      firstName: 'Grace',
      lastName: 'Hopper',
    });
    expect(usersRepo.update).toHaveBeenCalledWith(sampleUser.id, { isActive: false });
    expect(usersRepo.softDelete).toHaveBeenCalledWith(sampleUser.id);
  });

  it('returns null from findAuthenticatedById when user is missing or inactive', async () => {
    usersRepo.findById.mockResolvedValueOnce(null);
    expect(await service.findAuthenticatedById(sampleUser.id)).toBeNull();

    usersRepo.findById.mockResolvedValueOnce({ ...sampleUser, isActive: false });
    expect(await service.findAuthenticatedById(sampleUser.id)).toBeNull();

    usersRepo.findById.mockResolvedValueOnce({
      ...sampleUser,
      firstName: null,
      lastName: null,
    });
    const active = await service.findAuthenticatedById(sampleUser.id);
    expect(active?.displayName).toBe('ada@example.com');
  });
});
