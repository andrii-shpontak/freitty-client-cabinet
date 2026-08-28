import { describe, expect, it } from 'vitest';
import type { OrderListItemDto, OrderStatus, OrderType, UserDto } from '@freitty/contracts';
import { dropTargetStatus, nextStatus } from './pipeline-transitions';

function order(type: OrderType, status: OrderStatus): OrderListItemDto {
  return {
    number: 'FR000001',
    type,
    status,
    flags: [],
    refN: null,
    subOrders: [],
    subOrderCount: 0,
    services: [],
    hubCode: 'MARKHAM',
    hubName: 'Markham Hub',
    scheduledAt: '2026-04-12T09:00:00.000Z',
    qtyLabel: '10 × Standard',
    declaredQty: 10,
    actualQty: null,
    carrierLabel: 'Self pickup',
    destination: null,
    createdBy: { shortCode: 'U2', name: 'Dispatcher', role: 'DISPATCHER' },
    nextAction: null,
    nextActionDueLabel: null,
    trailerSummary: null,
    isDraft: status === 'DRAFT',
    counts: { comments: 0, photos: 0 },
  };
}

const admin: UserDto = {
  id: 'u1',
  email: 'admin@freitty.test',
  name: 'Admin',
  shortCode: 'U1',
  role: 'ADMIN',
  avatarUrl: null,
  companyName: 'Freitty',
};
const dispatcher: UserDto = { ...admin, id: 'u2', shortCode: 'U2', role: 'DISPATCHER' };

describe('nextStatus', () => {
  it('walks a consolidation order through all seven columns', () => {
    expect(nextStatus(order('CONSOLIDATION', 'DRAFT'))).toBe('READY');
    expect(nextStatus(order('CONSOLIDATION', 'IN_PROGRESS'))).toBe('CONSOLIDATED');
    expect(nextStatus(order('CONSOLIDATION', 'IN_TRANSIT'))).toBe('DECONSOLIDATED');
  });

  it('skips both consolidation states for a cross-dock order', () => {
    expect(nextStatus(order('CROSS_DOCK', 'IN_PROGRESS'))).toBe('IN_TRANSIT');
    expect(nextStatus(order('CROSS_DOCK', 'IN_TRANSIT'))).toBe('CLOSED');
  });

  it('has no move left at the end of the flow', () => {
    expect(nextStatus(order('CONSOLIDATION', 'CLOSED'))).toBeNull();
    // CONSOLIDATED is off a cross-dock order's flow entirely.
    expect(nextStatus(order('CROSS_DOCK', 'CONSOLIDATED'))).toBeNull();
  });
});

describe('dropTargetStatus', () => {
  it('lets an ADMIN advance any step', () => {
    expect(dropTargetStatus(order('CROSS_DOCK', 'IN_PROGRESS'), admin)).toBe('IN_TRANSIT');
  });

  it('limits a DISPATCHER to DRAFT -> READY', () => {
    expect(dropTargetStatus(order('CROSS_DOCK', 'DRAFT'), dispatcher)).toBe('READY');
    expect(dropTargetStatus(order('CROSS_DOCK', 'READY'), dispatcher)).toBeNull();
    expect(dropTargetStatus(order('CONSOLIDATION', 'IN_PROGRESS'), dispatcher)).toBeNull();
  });

  it('grants nothing to a signed-out user', () => {
    expect(dropTargetStatus(order('CROSS_DOCK', 'READY'), null)).toBeNull();
  });
});
