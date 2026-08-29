import { UserRole, type UserDto } from '@freitty/contracts';

export type PermittedAction = 'addSupply' | 'advanceStatus';

const ADMIN_ONLY_ACTIONS: readonly PermittedAction[] = ['addSupply', 'advanceStatus'];

/**
 * The API is the enforcement point — it answers 403 whatever the UI renders. This
 * only hides controls that would fail, so it stays coarse: a DISPATCHER's one legal
 * transition (DRAFT -> READY) is modelled as the submit action, not `advanceStatus`.
 */
export function can(user: UserDto | null, action: PermittedAction): boolean {
  if (!user) return false;
  return ADMIN_ONLY_ACTIONS.includes(action) ? user.role === UserRole.ADMIN : true;
}
