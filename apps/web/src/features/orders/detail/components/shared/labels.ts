import type { ServiceType, SupplyCategory } from '@freitty/contracts';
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
