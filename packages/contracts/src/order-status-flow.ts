import { ORDER_STATUSES, type OrderStatus, type OrderType } from './enums.js';

// One canonical spelling per status, for the API's transition errors and column headers and
// the web's status-flow step list. Distinct from the web's coarser statusBadge(), which
// folds four statuses into a single "In progress" badge.
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  READY: 'Ready',
  IN_PROGRESS: 'In Progress',
  CONSOLIDATED: 'Consolidated',
  IN_TRANSIT: 'In Transit',
  DECONSOLIDATED: 'Deconsolidated',
  CLOSED: 'Closed',
};

// CONSOLIDATED and DECONSOLIDATED describe physically merging and splitting a consolidated
// load, so a cross-dock order never enters them. Every other status is shared, which is why
// the consolidation flow is ORDER_STATUSES itself — and why the board, which shows one
// column per status, is in that same order.
export const STATUS_FLOW_BY_TYPE: Record<OrderType, readonly OrderStatus[]> = {
  CROSS_DOCK: ['DRAFT', 'READY', 'IN_PROGRESS', 'IN_TRANSIT', 'CLOSED'],
  CONSOLIDATION: ORDER_STATUSES,
};

/** The single status an order of this type may move to next, or null at the end of its flow.
 * Shared so the board refuses a drag the API would answer 400 to. */
export function nextStatusInFlow(type: OrderType, current: OrderStatus): OrderStatus | null {
  const flow = STATUS_FLOW_BY_TYPE[type];
  const index = flow.indexOf(current);
  if (index === -1 || index === flow.length - 1) return null;
  return flow[index + 1] ?? null;
}
