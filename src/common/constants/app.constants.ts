export const METADATA_KEYS = {
  IS_PUBLIC: 'isPublic',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
} as const;

export const AUTH_COOKIE_NAMES = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  CSRF_TOKEN: 'csrf_token',
} as const;

export const HEADER_NAMES = {
  CORRELATION_ID: 'x-correlation-id',
  CSRF_TOKEN: 'x-csrf-token',
} as const;
