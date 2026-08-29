import {
  nextStatusInFlow,
  ORDER_STATUS_LABELS,
  STATUS_FLOW_BY_TYPE,
  OrderStatus,
  OrderType,
  UserRole,
} from '@freitty/contracts';

export function statusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status];
}

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

/** Only a forward move of exactly one step along the order type's own flow is legal. */
export function checkTransition(type: OrderType, current: OrderStatus, target: OrderStatus): TransitionCheck {
  if (current === target) {
    return { ok: false, reason: `Order is already ${statusLabel(target)}` };
  }

  if (!STATUS_FLOW_BY_TYPE[type].includes(target)) {
    return {
      ok: false,
      reason: `${statusLabel(target)} does not apply to a ${type === OrderType.CONSOLIDATION ? 'consolidation' : 'cross-dock'} order`,
    };
  }

  const next = nextStatusInFlow(type, current);
  if (next === null) {
    return { ok: false, reason: `Order is ${statusLabel(current)} and cannot be moved further` };
  }
  if (next !== target) {
    return {
      ok: false,
      reason: `Cannot move from ${statusLabel(current)} to ${statusLabel(target)}; the next step is ${statusLabel(next)}`,
    };
  }
  return { ok: true };
}

/** A dispatcher acts for the client, and a client may only hand a draft over as Ready. */
export function canRoleTransition(role: UserRole, current: OrderStatus, target: OrderStatus): boolean {
  if (role === UserRole.ADMIN) return true;
  return current === OrderStatus.DRAFT && target === OrderStatus.READY;
}
