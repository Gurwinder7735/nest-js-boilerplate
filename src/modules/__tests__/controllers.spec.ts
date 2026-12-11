import type { AuthenticatedUser } from '@/common/interfaces/authenticated-user.interface';
import type { DatabaseService } from '@/database/database.service';
import { PermissionsController } from '@/modules/permissions/controllers/permissions.controller';
import { PermissionsService } from '@/modules/permissions/services/permissions.service';
import { RolesController } from '@/modules/roles/controllers/roles.controller';
import type { RolesService } from '@/modules/roles/services/roles.service';
import { UsersController } from '@/modules/users/controllers/users.controller';
import type { UsersService } from '@/modules/users/services/users.service';
import { FilesController } from '@/modules/files/controllers/files.controller';
import type { StorageService } from '@/infrastructure/storage/storage.service';
import { JobsController } from '@/modules/jobs/controllers/jobs.controller';
import type { QueueService } from '@/infrastructure/queue/queue.service';
import { EntityNotFoundException } from '@/common/exceptions/app.exception';
import type { Response } from 'express';

describe('Resource Controllers & PermissionsService', () => {
  const user: AuthenticatedUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'admin@example.com',
    firstName: 'Admin',
    lastName: 'User',
    displayName: 'Admin User',
    roles: ['admin'],
    permissions: ['users.read'],
    isActive: true,
    isEmailVerified: true,
    authMode: 'credentials',
  };

  it('PermissionsService & PermissionsController list permissions', async () => {
    const db = {
      permission: { findMany: jest.fn().mockResolvedValue([{ id: 'p1', key: 'users.read' }]) },
    } as unknown as DatabaseService;
    const svc = new PermissionsService(db);
    const ctrl = new PermissionsController(svc);
    const res = await ctrl.findAll('users');
    expect(res.data).toHaveLength(1);
  });

  it('UsersController delegates CRUD and profile actions', async () => {
    const usersSvc = {
      findById: jest.fn().mockResolvedValue(user),
      updateProfile: jest.fn().mockResolvedValue(user),
      findAll: jest.fn().mockResolvedValue({
        items: [user],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      }),
      create: jest.fn().mockResolvedValue(user),
      updateUser: jest.fn().mockResolvedValue(user),
      setActiveStatus: jest.fn().mockResolvedValue(user),
      assignRoles: jest.fn().mockResolvedValue(user),
      softDelete: jest.fn().mockResolvedValue({ deleted: true }),
    } as unknown as UsersService;

    const ctrl = new UsersController(usersSvc);
    await ctrl.getMe(user);
    await ctrl.updateMe(user.id, { firstName: 'Updated' });
    const list = await ctrl.findAll({ page: 1, limit: 10, sortOrder: 'desc' as never });
    expect(list.meta?.total).toBe(1);
    await ctrl.findOne(user.id);
    await ctrl.create({ email: 'a@b.com', password: 'Password123!' });
    await ctrl.update(user.id, { firstName: 'X' });
    await ctrl.activate(user.id);
    await ctrl.deactivate(user.id);
    await ctrl.assignRoles(user.id, { roleIds: ['507f1f77bcf86cd799439022'] });
    await ctrl.remove(user.id);
  });

  it('RolesController delegates CRUD actions', async () => {
    const rolesSvc = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({ id: 'r1' }),
      create: jest.fn().mockResolvedValue({ id: 'r1' }),
      update: jest.fn().mockResolvedValue({ id: 'r1' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    } as unknown as RolesService;

    const ctrl = new RolesController(rolesSvc);
    await ctrl.findAll();
    await ctrl.findOne('507f1f77bcf86cd799439022');
    await ctrl.create({ name: 'editor' });
    await ctrl.update('507f1f77bcf86cd799439022', { description: 'Desc' });
    await ctrl.remove('507f1f77bcf86cd799439022');
  });

  it('FilesController & JobsController handle upload/download/delete and job status', async () => {
    const storageSvc = {
      uploadFile: jest.fn().mockResolvedValue({ id: 'f1' }),
      getFileContent: jest.fn().mockResolvedValue({
        record: { originalName: 'a.txt', mimeType: 'text/plain' },
        buffer: Buffer.from('hi'),
      }),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    } as unknown as StorageService;
    const filesCtrl = new FilesController(storageSvc);

    await filesCtrl.upload(
      { originalname: 'a.txt', mimetype: 'text/plain', size: 2, buffer: Buffer.from('hi') },
      user.id,
    );
    const res = { setHeader: jest.fn(), send: jest.fn() } as unknown as Response;
    await filesCtrl.download('507f1f77bcf86cd799439022', res);
    expect(res.send).toHaveBeenCalled();
    await filesCtrl.remove('507f1f77bcf86cd799439022');

    const queueSvc = {
      enqueueBackgroundJob: jest.fn().mockResolvedValue({ id: 'j1', name: 'sync' }),
      getJobStatus: jest
        .fn()
        .mockResolvedValueOnce({ id: 'j1', state: 'completed' })
        .mockResolvedValueOnce(null),
    } as unknown as QueueService;
    const jobsCtrl = new JobsController(queueSvc);

    await jobsCtrl.dispatch({ taskType: 'sync' });
    expect((await jobsCtrl.getStatus('j1')).data.state).toBe('completed');
    await expect(jobsCtrl.getStatus('missing')).rejects.toBeInstanceOf(EntityNotFoundException);
  });
});
