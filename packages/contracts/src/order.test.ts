import { describe, it, expect } from 'vitest';
import { createOrderInputSchema, orderListQuerySchema } from './order.js';

const baseInput = {
  hubCode: 'MARKHAM',
  scheduledAt: '2026-04-17T08:55:00Z',
  declaredQty: 10,
  unitType: 'STANDARD' as const,
  services: [],
};

describe('createOrderInputSchema', () => {
  it('rejects CONSOLIDATION without subOrders', () => {
    const result = createOrderInputSchema.safeParse({
      ...baseInput,
      type: 'CONSOLIDATION',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['subOrders']);
  });

  it('accepts CONSOLIDATION with a non-empty subOrders array', () => {
    const result = createOrderInputSchema.safeParse({
      ...baseInput,
      type: 'CONSOLIDATION',
      subOrders: [{ refN: 'REF-1001', palletQty: 9 }],
    });

    expect(result.success).toBe(true);
  });

  it('rejects CROSS_DOCK without refN', () => {
    const result = createOrderInputSchema.safeParse({
      ...baseInput,
      type: 'CROSS_DOCK',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['refN']);
  });

  it('accepts CROSS_DOCK with refN', () => {
    const result = createOrderInputSchema.safeParse({
      ...baseInput,
      type: 'CROSS_DOCK',
      refN: 'REF-1012',
    });

    expect(result.success).toBe(true);
  });
  it('waives the completeness rules for a draft, which is incomplete by definition', () => {
    expect(
      createOrderInputSchema.safeParse({ ...baseInput, type: 'CROSS_DOCK', asDraft: true }).success,
    ).toBe(true);
    expect(
      createOrderInputSchema.safeParse({ ...baseInput, type: 'CONSOLIDATION', asDraft: true }).success,
    ).toBe(true);
  });

  it('still enforces the rules when asDraft is false', () => {
    expect(
      createOrderInputSchema.safeParse({ ...baseInput, type: 'CROSS_DOCK', asDraft: false }).success,
    ).toBe(false);
  });
});

describe('orderListQuerySchema', () => {
  it('defaults to the widest view so the unfiltered list shows every order', () => {
    const result = orderListQuerySchema.parse({});

    expect(result.dateRange).toBe('ALL_TIME');
    expect(result.tab).toBe('all');
    expect(result.hub).toBe('ALL');
    expect(result.status).toBe('ANY');
    expect(result.page).toBe(1);
    expect(result.limit).toBe(6);
  });

  it('coerces page and limit, which arrive as query strings', () => {
    const result = orderListQuerySchema.parse({ page: '3', limit: '20' });

    expect(result.page).toBe(3);
    expect(result.limit).toBe(20);
  });
});
