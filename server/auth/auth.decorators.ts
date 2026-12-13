import { createParamDecorator, type ExecutionContext, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import type { UserRole } from '../db/schema.js';
import { AuthGuard } from './auth.guard.js';
import type { AuthUser } from './auth.types.js';

export const ROLES_KEY = 'roles';

/** Require a logged-in user, optionally with one of the given roles. */
export const Auth = (...roles: UserRole[]) => applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(AuthGuard));

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
