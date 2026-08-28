import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@freitty/contracts';

export const ROLES_KEY = 'roles';

/** Restricts a controller or handler to the listed roles; absent means any authenticated user. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
