export const DEFAULT_TEST_PERMISSIONS = [
  { key: 'users.read', module: 'users', description: 'View users' },
  { key: 'users.create', module: 'users', description: 'Create users' },
  { key: 'users.update', module: 'users', description: 'Update users' },
  { key: 'users.delete', module: 'users', description: 'Delete users' },
  { key: 'roles.read', module: 'roles', description: 'View roles' },
  { key: 'roles.manage', module: 'roles', description: 'Manage roles' },
  { key: 'permissions.read', module: 'permissions', description: 'View permissions' },
  { key: 'files.upload', module: 'files', description: 'Upload files' },
  { key: 'jobs.manage', module: 'jobs', description: 'Manage jobs' },
] as const;

export const TEST_PASSWORD = 'StrongTestPassword123!';
