import type { OrderStatus, OrderType, UserRole } from '@freitty/contracts';

const STATUS_LABELS: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  READY: 'Ready',
  IN_PROGRESS: 'In Progress',
  CONSOLIDATED: 'Consolidated',
  IN_TRANSIT: 'In Transit',
  DECONSOLIDATED: 'Deconsolidated',
  CLOSED: 'Closed',
};

// Board order (contracts' PIPELINE_COLUMNS). CONSOLIDATED and DECONSOLIDATED describe
// physically merging and splitting a consolidated load, so a CROSS_DOCK order never enters them.
const CONSOLIDATION_FLOW: readonly OrderStatus[] = [
  'DRAFT',
  'READY',
  'IN_PROGRESS',
  'CONSOLIDATED',
  'IN_TRANSIT',
  'DECONSOLIDATED',
  'CLOSED',
];

const CROSS_DOCK_FLOW: readonly OrderStatus[] = ['DRAFT', 'READY', 'IN_PROGRESS', 'IN_TRANSIT', 'CLOSED'];

export function statusLabel(status: OrderStatus): string {
  return STATUS_LABELS[status];
}

export function statusFlowFor(type: OrderType): readonly OrderStatus[] {
  return type === 'CONSOLIDATION' ? CONSOLIDATION_FLOW : CROSS_DOCK_FLOW;
}

/** The single status an order of this type may move to next, or null when it is already CLOSED. */
export function nextStatusFor(type: OrderType, current: OrderStatus): OrderStatus | null {
  const flow = statusFlowFor(type);
  const index = flow.indexOf(current);
  if (index === -1 || index === flow.length - 1) return null;
  return flow[index + 1] ?? null;
}

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

/** Only a forward move of exactly one step along the order type's own flow is legal. */
export function checkTransition(type: OrderType, current: OrderStatus, target: OrderStatus): TransitionCheck {
  if (current === target) {
    return { ok: false, reason: `Order is already ${statusLabel(target)}` };
  }

  const flow = statusFlowFor(type);
  if (!flow.includes(target)) {
    return {
      ok: false,
      reason: `${statusLabel(target)} does not apply to a ${type === 'CONSOLIDATION' ? 'consolidation' : 'cross-dock'} order`,
    };
  }

  const next = nextStatusFor(type, current);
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
  if (role === 'ADMIN') return true;
  return current === 'DRAFT' && target === 'READY';
}
