import type { OrderStatus, ServiceType, SupplyCategory } from '@freitty/contracts';
import type { BadgeVariant } from '../../../../../components/ui/badge';

export {
  SERVICE_LABELS,
  TRAILER_TYPE_LABELS,
  OPERATION_KIND_LABELS,
  SUPPLY_CATEGORY_LABELS,
  UNIT_TYPE_LABELS,
} from '../../../../../lib/domain-labels';

// domain-and-api-spec.md §4: both seeded hubs sit in Ontario. OrderDetailDto has no
// province field, so this mirrors the seed rather than fabricating data.
export const HUB_PROVINCE: Record<string, string> = {
  MARKHAM: 'ON',
  TORONTO: 'ON',
};

export const SERVICE_BADGE_VARIANT: Record<ServiceType, BadgeVariant> = {
  TRANSLOAD: 'prog',
  RESTOCK_AND_REWORK: 'consol',
  STORAGE: 'warn',
  PICKUP: 'simple',
};

export const SUPPLY_CATEGORY_BADGE_VARIANT: Record<SupplyCategory, BadgeVariant> = {
  SECUREMENT: 'prog',
  EDGE_PROTECT: 'warn',
  WRAP: 'new',
};

// Bold label per status shown in the meta grid's "Status flow" step list. Distinct
// from order-display.ts's coarser statusBadge() grouping (which folds four statuses
// into one "In progress" label) — the flow needs to highlight one specific step.
export const STATUS_FLOW_STEP_LABELS: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  READY: 'Ready',
  IN_PROGRESS: 'In Progress',
  CONSOLIDATED: 'Consolidated',
  IN_TRANSIT: 'In Transit',
  DECONSOLIDATED: 'Deconsolidated',
  CLOSED: 'Closed',
};
