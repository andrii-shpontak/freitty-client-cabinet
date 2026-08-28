import { PIPELINE_COLUMNS, type OrderListItemDto, type OrderStatus, type OrderType, type UserDto } from '@freitty/contracts';
import { can } from '../../../../lib/permissions';

/**
 * The board only ever offers a forward move of exactly one step. A cross-dock order
 * is never consolidated or deconsolidated, so those two columns drop out of its flow.
 * The API enforces the same rule; this copy exists to stop a gesture that would 400.
 */
const FLOW_BY_TYPE: Record<OrderType, readonly OrderStatus[]> = {
  CROSS_DOCK: ['DRAFT', 'READY', 'IN_PROGRESS', 'IN_TRANSIT', 'CLOSED'],
  CONSOLIDATION: PIPELINE_COLUMNS,
};

export function nextStatus(order: OrderListItemDto): OrderStatus | null {
  const flow = FLOW_BY_TYPE[order.type];
  const index = flow.indexOf(order.status);
  if (index === -1 || index === flow.length - 1) return null;
  return flow[index + 1] ?? null;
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
  return order.status === 'DRAFT' ? next : null;
}
