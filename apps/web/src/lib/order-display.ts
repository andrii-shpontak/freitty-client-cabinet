import { OrderFlag, OrderStatus, OrderType, UnitType } from '@freitty/contracts';
import type { BadgeVariant } from '../components/ui/badge';

export interface OrderBadgeInfo {
  variant: BadgeVariant;
  label: string;
}

/**
 * Status -> badge mapping per domain-and-api-spec.md §2. A MISSING_PHOTO flag
 * always wins over the status-derived badge.
 */
export function statusBadge(status: OrderStatus, flags: OrderFlag[] = []): OrderBadgeInfo {
  if (flags.includes(OrderFlag.MISSING_PHOTO)) {
    return { variant: 'alert', label: 'Alert' };
  }

  switch (status) {
    case OrderStatus.DRAFT:
      return { variant: 'done', label: 'Draft' };
    case OrderStatus.READY:
      return { variant: 'new', label: 'New' };
    case OrderStatus.IN_PROGRESS:
    case OrderStatus.CONSOLIDATED:
    case OrderStatus.IN_TRANSIT:
    case OrderStatus.DECONSOLIDATED:
      return { variant: 'prog', label: 'In progress' };
    case OrderStatus.CLOSED:
      return { variant: 'done', label: 'Completed' };
  }
}

export function typeBadge(type: OrderType): OrderBadgeInfo {
  return type === OrderType.CONSOLIDATION
    ? { variant: 'consol', label: 'Consolidation' }
    : { variant: 'simple', label: 'Cross-Dock' };
}

const UNIT_SHORT_LABELS: Record<UnitType, string> = {
  STANDARD: 'Std',
  XL: 'XL',
};

/** `formatQty(15, 'STANDARD')` -> "15 × Standard". */
export function formatQty(qty: number, unitType: UnitType): string;
/** `formatQty({ STANDARD: 15, XL: 3 })` -> "15 Std + 3 XL". */
export function formatQty(breakdown: Partial<Record<UnitType, number>>): string;
export function formatQty(
  qtyOrBreakdown: number | Partial<Record<UnitType, number>>,
  unitType?: UnitType,
): string {
  if (typeof qtyOrBreakdown === 'number') {
    const label = unitType === UnitType.XL ? 'XL' : 'Standard';
    return `${qtyOrBreakdown} × ${label}`;
  }

  return Object.entries(qtyOrBreakdown)
    .filter((entry): entry is [UnitType, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([unit, qty]) => `${qty} ${UNIT_SHORT_LABELS[unit]}`)
    .join(' + ');
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export interface FormatDateOptions {
  withTime?: boolean;
}

/** `formatDate(iso)` -> "12 Apr"; `formatDate(iso, { withTime: true })` -> "12 Apr, 09:00". */
export function formatDate(iso: string, options: FormatDateOptions = {}): string {
  const date = new Date(iso);
  const datePart = new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short' }).format(date);
  if (!options.withTime) return datePart;
  const timePart = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${datePart}, ${timePart}`;
}
