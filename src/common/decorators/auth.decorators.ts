import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { METADATA_KEYS } from '../constants/app.constants';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

export const Public = () => SetMetadata(METADATA_KEYS.IS_PUBLIC, true);

export const Roles = (...roles: string[]) => SetMetadata(METADATA_KEYS.ROLES, roles);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(METADATA_KEYS.PERMISSIONS, permissions);

export const CurrentUser = createParamDecorator(
  (field: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) return undefined;
    return field ? user[field] : user;
  },
);
