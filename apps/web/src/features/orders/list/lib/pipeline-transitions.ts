import { nextStatusInFlow, OrderStatus, type OrderListItemDto, type UserDto } from '@freitty/contracts';
import { can } from '../../../../lib/permissions';

/** The board only ever offers a forward move of exactly one step, and refusing a drag the
 * API would answer 400 to is why the flow is shared rather than restated here. */
export function nextStatus(order: OrderListItemDto): OrderStatus | null {
  return nextStatusInFlow(order.type, order.status);
}

/**
 * The single column a card may be dropped on, or null if it may not be dragged at all.
 * A DISPATCHER only gets the `DRAFT -> READY` submission; every later hop is ADMIN-only
 * and would come back 403, so we never let the drag start.
 */
export function dropTargetStatus(order: OrderListItemDto, user: UserDto | null): OrderStatus | null {
  const next = nextStatus(order);
  if (next === null) return null;
  if (can(user, 'advanceStatus')) return next;
  return order.status === OrderStatus.DRAFT ? next : null;
}
