import { describe, expect, it } from 'vitest';
import { formatMoney, formatQty, statusBadge, typeBadge } from './order-display';

describe('statusBadge', () => {
  it('maps each in-flight status to the single "In progress" badge', () => {
    for (const status of ['IN_PROGRESS', 'CONSOLIDATED', 'IN_TRANSIT', 'DECONSOLIDATED'] as const) {
      expect(statusBadge(status)).toEqual({ variant: 'prog', label: 'In progress' });
    }
  });

  it('labels READY as "New" and CLOSED as "Completed"', () => {
    expect(statusBadge('READY')).toEqual({ variant: 'new', label: 'New' });
    expect(statusBadge('CLOSED')).toEqual({ variant: 'done', label: 'Completed' });
    expect(statusBadge('DRAFT')).toEqual({ variant: 'done', label: 'Draft' });
  });

  it('lets a MISSING_PHOTO flag override the status-derived badge', () => {
    expect(statusBadge('IN_PROGRESS', ['MISSING_PHOTO'])).toEqual({ variant: 'alert', label: 'Alert' });
    expect(statusBadge('CLOSED', ['MISSING_PHOTO'])).toEqual({ variant: 'alert', label: 'Alert' });
  });

  it('does not treat other flags as alerts, which would break the tab partition', () => {
    expect(statusBadge('READY', ['AWAITING_ACTION'])).toEqual({ variant: 'new', label: 'New' });
    expect(statusBadge('IN_PROGRESS', ['QTY_DELTA'])).toEqual({ variant: 'prog', label: 'In progress' });
  });
});

describe('typeBadge', () => {
  it('distinguishes the two order types', () => {
    expect(typeBadge('CONSOLIDATION').label).toBe('Consolidation');
    expect(typeBadge('CROSS_DOCK').label).toBe('Cross-Dock');
  });
});

describe('formatQty', () => {
  it('formats a single unit type', () => {
    expect(formatQty(23, 'STANDARD')).toBe('23 × Standard');
    expect(formatQty(10, 'XL')).toBe('10 × XL');
  });

  it('formats a mixed breakdown and drops empty units', () => {
    expect(formatQty({ STANDARD: 15, XL: 3 })).toBe('15 Std + 3 XL');
    expect(formatQty({ STANDARD: 23, XL: 0 })).toBe('23 Std');
  });
});

describe('formatMoney', () => {
  it('renders integer cents as dollars', () => {
    expect(formatMoney(5560)).toBe('$55.60');
    expect(formatMoney(0)).toBe('$0.00');
  });
});
