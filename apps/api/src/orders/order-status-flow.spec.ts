import { describe, expect, it } from 'vitest';
import { nextStatusInFlow, STATUS_FLOW_BY_TYPE, type OrderStatus } from '@freitty/contracts';
import { canRoleTransition, checkTransition } from './order-status-flow';

describe('order status flow', () => {
  it('models a consolidation order as the full seven-column board', () => {
    expect(STATUS_FLOW_BY_TYPE.CONSOLIDATION).toEqual([
      'DRAFT',
      'READY',
      'IN_PROGRESS',
      'CONSOLIDATED',
      'IN_TRANSIT',
      'DECONSOLIDATED',
      'CLOSED',
    ]);
  });

  it('drops CONSOLIDATED and DECONSOLIDATED from the cross-dock flow', () => {
    expect(STATUS_FLOW_BY_TYPE.CROSS_DOCK).toEqual(['DRAFT', 'READY', 'IN_PROGRESS', 'IN_TRANSIT', 'CLOSED']);
    expect(nextStatusInFlow('CROSS_DOCK', 'IN_PROGRESS')).toBe('IN_TRANSIT');
    expect(nextStatusInFlow('CONSOLIDATION', 'IN_PROGRESS')).toBe('CONSOLIDATED');
  });

  it('treats CLOSED as terminal', () => {
    expect(nextStatusInFlow('CROSS_DOCK', 'CLOSED')).toBeNull();
    expect(checkTransition('CROSS_DOCK', 'CLOSED', 'IN_TRANSIT')).toMatchObject({ ok: false });
  });

  it('accepts exactly the one-step forward move for each type', () => {
    for (const type of ['CROSS_DOCK', 'CONSOLIDATION'] as const) {
      const flow = STATUS_FLOW_BY_TYPE[type];
      for (let i = 0; i < flow.length - 1; i++) {
        expect(checkTransition(type, flow[i]!, flow[i + 1]!)).toEqual({ ok: true });
      }
    }
  });

  it('rejects skipping, reversing and no-op transitions', () => {
    expect(checkTransition('CONSOLIDATION', 'READY', 'CONSOLIDATED')).toMatchObject({
      ok: false,
      reason: expect.stringContaining('the next step is In Progress'),
    });
    expect(checkTransition('CROSS_DOCK', 'IN_TRANSIT', 'IN_PROGRESS')).toMatchObject({ ok: false });
    expect(checkTransition('CROSS_DOCK', 'READY', 'READY')).toMatchObject({
      ok: false,
      reason: 'Order is already Ready',
    });
  });

  it('rejects a consolidation-only status on a cross-dock order', () => {
    for (const status of ['CONSOLIDATED', 'DECONSOLIDATED'] as OrderStatus[]) {
      expect(checkTransition('CROSS_DOCK', 'IN_PROGRESS', status)).toMatchObject({
        ok: false,
        reason: expect.stringContaining('does not apply to a cross-dock order'),
      });
    }
  });

  it('lets a dispatcher promote a draft and nothing else', () => {
    expect(canRoleTransition('DISPATCHER', 'DRAFT', 'READY')).toBe(true);
    expect(canRoleTransition('DISPATCHER', 'READY', 'IN_PROGRESS')).toBe(false);
    expect(canRoleTransition('DISPATCHER', 'IN_TRANSIT', 'CLOSED')).toBe(false);
    expect(canRoleTransition('ADMIN', 'READY', 'IN_PROGRESS')).toBe(true);
    expect(canRoleTransition('ADMIN', 'DRAFT', 'READY')).toBe(true);
  });
});
