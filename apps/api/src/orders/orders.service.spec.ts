import { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../config/env.schema';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

// Integration tests against the real seeded Postgres instance (port 5435) — per project decision,
// GET /orders filtering/pagination/tabCounts and order-number generation are exactly the logic
// worth testing against a real DB rather than mocks. All fixtures below live under a dedicated
// test Company/Hub/Carrier/User set (ORDTEST_ prefix) so results never depend on seed row
// ordering or on the seed run having completed, and everything is torn down in afterAll.
describe('OrdersService (integration)', () => {
  const prisma = new PrismaService(
    new ConfigService<Env, true>({
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://freitty:freitty@localhost:5435/freitty?schema=public',
      PORT: 3001,
      JWT_SECRET: 'test-secret',
      JWT_ACCESS_TTL: '15m',
      REFRESH_TTL_DAYS: 30,
      GOOGLE_CLIENT_ID: '',
      AUTH_DEV_LOGIN_ENABLED: true,
      CORS_ORIGINS: 'http://localhost:5173',
      NODE_ENV: 'test',
    } as Env),
  );
  const ordersService = new OrdersService(prisma);

  let companyId: string;
  let hubA: { id: string; code: string };
  let hubB: { id: string; code: string };
  let carrierId: string;
  let user: AuthenticatedUser;
  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

  beforeAll(async () => {
    await prisma.onModuleInit();

    const company = await prisma.company.create({ data: { name: 'ORDTEST Filters Co' } });
    companyId = company.id;

    const hubARow = await prisma.hub.create({
      data: { code: 'ORDTEST_MKM', name: 'ORDTEST Markham', province: 'ON', city: 'Markham', address: '1 Test St' },
    });
    const hubBRow = await prisma.hub.create({
      data: { code: 'ORDTEST_TOR', name: 'ORDTEST Toronto', province: 'ON', city: 'Toronto', address: '2 Test St' },
    });
    hubA = { id: hubARow.id, code: hubARow.code };
    hubB = { id: hubBRow.id, code: hubBRow.code };

    const carrier = await prisma.carrier.create({ data: { name: 'ORDTEST Carrier' } });
    carrierId = carrier.id;

    const creator = await prisma.user.create({
      data: { email: 'ordtest-admin@test.local', name: 'ORDTEST Admin', shortCode: 'OT1', role: 'ADMIN', companyId },
    });
    user = { id: creator.id, email: creator.email, role: creator.role, companyId };

    const orderDefaults = { companyId, createdById: creator.id, unitType: 'STANDARD' as const };

    // o1: cross-dock, READY, hubA, "today" — participates in TODAY / crossDock / q(number) checks.
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-001',
        type: 'CROSS_DOCK',
        status: 'READY',
        hubId: hubA.id,
        refN: 'TESTREF-101',
        scheduledAt: now,
        declaredQty: 10,
      },
    });
    // o2: cross-dock, IN_PROGRESS, hubB, -3 days — inside LAST_30_DAYS, outside TODAY.
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-002',
        type: 'CROSS_DOCK',
        status: 'IN_PROGRESS',
        hubId: hubB.id,
        refN: 'TESTREF-102',
        scheduledAt: daysAgo(3),
        declaredQty: 5,
      },
    });
    // o3: cross-dock, CLOSED, hubA, -40 days — outside LAST_30_DAYS.
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-003',
        type: 'CROSS_DOCK',
        status: 'CLOSED',
        hubId: hubA.id,
        refN: 'TESTREF-103',
        scheduledAt: daysAgo(40),
        declaredQty: 8,
      },
    });
    // o4: consolidation, IN_PROGRESS, hubA, -1 day, 2 sub-orders — q(sub-order refN) check.
    const o4 = await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-004',
        type: 'CONSOLIDATION',
        status: 'IN_PROGRESS',
        hubId: hubA.id,
        scheduledAt: daysAgo(1),
        declaredQty: 20,
        carrierId,
      },
    });
    await prisma.subOrder.createMany({
      data: [
        { orderId: o4.id, code: 'TESTORD-004-1', refN: 'TESTSUB-201', palletQty: 6, sortIndex: 0 },
        { orderId: o4.id, code: 'TESTORD-004-2', refN: 'TESTSUB-202', palletQty: 9, sortIndex: 1 },
      ],
    });
    // o5: consolidation, CLOSED, hubB, -2 days.
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-005',
        type: 'CONSOLIDATION',
        status: 'CLOSED',
        hubId: hubB.id,
        scheduledAt: daysAgo(2),
        declaredQty: 15,
      },
    });
    // o6: cross-dock, IN_PROGRESS, hubA, "today", MISSING_PHOTO — must land in "alerts", not "crossDock".
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-006',
        type: 'CROSS_DOCK',
        status: 'IN_PROGRESS',
        hubId: hubA.id,
        refN: 'TESTREF-106',
        scheduledAt: now,
        declaredQty: 7,
        flags: ['MISSING_PHOTO'],
      },
    });
    // o7: consolidation, DRAFT, hubA, "today" — must land in "drafts" only.
    await prisma.order.create({
      data: {
        ...orderDefaults,
        number: 'TESTORD-007',
        type: 'CONSOLIDATION',
        status: 'DRAFT',
        hubId: hubA.id,
        scheduledAt: now,
        declaredQty: 0,
      },
    });
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { companyId } });
    await prisma.carrier.delete({ where: { id: carrierId } });
    await prisma.hub.delete({ where: { id: hubA.id } });
    await prisma.hub.delete({ where: { id: hubB.id } });
    await prisma.user.deleteMany({ where: { companyId } });
    await prisma.company.delete({ where: { id: companyId } });
    await prisma.onModuleDestroy();
  });

  function baseQuery(overrides: Partial<Parameters<OrdersService['listOrders']>[0]> = {}) {
    return {
      tab: 'all' as const,
      hub: 'ALL' as const,
      dateRange: 'LAST_30_DAYS' as const,
      status: 'ANY' as const,
      page: 1,
      limit: 50,
      ...overrides,
    };
  }

  describe('tabCounts', () => {
    it('partitions all 7 fixture orders into drafts/alerts/crossDock/consolidation with no overlap', async () => {
      const result = await ordersService.listOrders(baseQuery({ dateRange: 'LAST_30_DAYS' }), user);
      // o3 is -40 days, outside LAST_30_DAYS, so scope here is 6 of the 7 fixtures.
      expect(result.tabCounts).toEqual({ all: 6, crossDock: 2, consolidation: 2, alerts: 1, drafts: 1 });
      expect(result.tabCounts.crossDock + result.tabCounts.consolidation + result.tabCounts.alerts + result.tabCounts.drafts).toBe(
        result.tabCounts.all,
      );
    });

    it('reflects the hub filter but not the tab filter itself', async () => {
      const result = await ordersService.listOrders(baseQuery({ hub: hubA.code as 'MARKHAM' | 'TORONTO' | 'ALL', tab: 'drafts' }), user);
      // hubA fixtures (within LAST_30_DAYS): o1, o3(excluded, -40d), o4, o6, o7 -> 4 in scope.
      expect(result.tabCounts).toEqual({ all: 4, crossDock: 1, consolidation: 1, alerts: 1, drafts: 1 });
      // Selecting tab=drafts must not change the counters — only the returned items.
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.number).toBe('TESTORD-007');
    });

    it('reflects the status=IN_PROGRESS filter', async () => {
      const result = await ordersService.listOrders(baseQuery({ status: 'IN_PROGRESS' }), user);
      // In-flight among fixtures: o2, o4, o6 (o1=READY, o3/o5=CLOSED, o7=DRAFT excluded from in-flight).
      expect(result.tabCounts).toEqual({ all: 3, crossDock: 1, consolidation: 1, alerts: 1, drafts: 0 });
    });
  });

  describe('filtering + pagination', () => {
    it('dateRange=TODAY includes only same-day orders', async () => {
      const result = await ordersService.listOrders(baseQuery({ dateRange: 'TODAY', limit: 50 }), user);
      const numbers = result.items.map((item) => item.number);
      expect(numbers).toEqual(expect.arrayContaining(['TESTORD-001', 'TESTORD-006', 'TESTORD-007']));
      expect(numbers).not.toContain('TESTORD-002'); // -3 days
      expect(numbers).not.toContain('TESTORD-003'); // -40 days
    });

    it('dateRange=THIS_WEEK excludes a 40-day-old order and includes today', async () => {
      const result = await ordersService.listOrders(baseQuery({ dateRange: 'THIS_WEEK', limit: 50 }), user);
      const numbers = result.items.map((item) => item.number);
      expect(numbers).toContain('TESTORD-001');
      expect(numbers).not.toContain('TESTORD-003');
    });

    it('q searches order number, refN, and sub-order refN', async () => {
      const byNumber = await ordersService.listOrders(baseQuery({ q: 'TESTORD-002' }), user);
      expect(byNumber.items.map((i) => i.number)).toEqual(['TESTORD-002']);

      const byRefN = await ordersService.listOrders(baseQuery({ q: 'TESTREF-106' }), user);
      expect(byRefN.items.map((i) => i.number)).toEqual(['TESTORD-006']);

      const bySubOrderRefN = await ordersService.listOrders(baseQuery({ q: 'TESTSUB-201' }), user);
      expect(bySubOrderRefN.items.map((i) => i.number)).toEqual(['TESTORD-004']);
    });

    it('paginates without dropping or duplicating rows across pages', async () => {
      const scoped = baseQuery({ dateRange: 'LAST_30_DAYS', limit: 2 });
      const page1 = await ordersService.listOrders({ ...scoped, page: 1 }, user);
      const page2 = await ordersService.listOrders({ ...scoped, page: 2 }, user);
      const page3 = await ordersService.listOrders({ ...scoped, page: 3 }, user);

      expect(page1.total).toBe(6);
      expect(page1.items).toHaveLength(2);
      expect(page2.items).toHaveLength(2);
      expect(page3.items).toHaveLength(2);

      const allNumbers = [...page1.items, ...page2.items, ...page3.items].map((i) => i.number).sort();
      expect(allNumbers).toEqual(
        ['TESTORD-001', 'TESTORD-002', 'TESTORD-004', 'TESTORD-005', 'TESTORD-006', 'TESTORD-007'].sort(),
      );
      expect(new Set(allNumbers).size).toBe(6); // no duplicates
    });

    it('maps a consolidation order with its sub-orders in the list response', async () => {
      const result = await ordersService.listOrders(baseQuery({ q: 'TESTORD-004' }), user);
      const item = result.items[0];
      expect(item?.type).toBe('CONSOLIDATION');
      expect(item?.subOrderCount).toBe(2);
      expect(item?.subOrders.map((s) => s.code)).toEqual(['TESTORD-004-1', 'TESTORD-004-2']);
    });
  });

  describe('order number generation', () => {
    const createdOrderIds: string[] = [];

    afterAll(async () => {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    });

    it('generates sequential FR00XXXX numbers with no collisions', async () => {
      const first = await ordersService.createOrder(
        { type: 'CROSS_DOCK', hubCode: hubA.code, refN: 'GEN-1', scheduledAt: now.toISOString(), declaredQty: 3, unitType: 'STANDARD', services: [] },
        user,
      );
      const second = await ordersService.createOrder(
        { type: 'CROSS_DOCK', hubCode: hubA.code, refN: 'GEN-2', scheduledAt: now.toISOString(), declaredQty: 3, unitType: 'STANDARD', services: [] },
        user,
      );
      createdOrderIds.push(
        (await prisma.order.findUniqueOrThrow({ where: { number: first.number } })).id,
        (await prisma.order.findUniqueOrThrow({ where: { number: second.number } })).id,
      );

      expect(first.number).toMatch(/^FR\d{6}$/);
      expect(second.number).toMatch(/^FR\d{6}$/);
      expect(Number(second.number.slice(2))).toBe(Number(first.number.slice(2)) + 1);
    });

    it('stays collision-free under concurrent creation', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          ordersService.createOrder(
            {
              type: 'CROSS_DOCK',
              hubCode: hubA.code,
              refN: `GEN-CONC-${i}`,
              scheduledAt: now.toISOString(),
              declaredQty: 1,
              unitType: 'STANDARD',
              services: [],
            },
            user,
          ),
        ),
      );
      const numbers = results.map((r) => r.number);
      const ids = await Promise.all(numbers.map((n) => prisma.order.findUniqueOrThrow({ where: { number: n } }).then((o) => o.id)));
      createdOrderIds.push(...ids);

      expect(new Set(numbers).size).toBe(5); // all unique
      const suffixes = numbers.map((n) => Number(n.slice(2))).sort((a, b) => a - b);
      for (let i = 1; i < suffixes.length; i++) {
        expect(suffixes[i]).toBe(suffixes[i - 1]! + 1); // contiguous, no gaps or dupes
      }
    });

    it('creates a consolidation order with correctly-coded sub-orders', async () => {
      const created = await ordersService.createOrder(
        {
          type: 'CONSOLIDATION',
          hubCode: hubA.code,
          scheduledAt: now.toISOString(),
          declaredQty: 25,
          unitType: 'STANDARD',
          services: [],
          subOrders: [
            { refN: 'GEN-SUB-1', palletQty: 4 },
            { refN: 'GEN-SUB-2', palletQty: 8 },
          ],
        },
        user,
      );
      createdOrderIds.push((await prisma.order.findUniqueOrThrow({ where: { number: created.number } })).id);

      expect(created.type).toBe('CONSOLIDATION');
      expect(created.status).toBe('READY');
      expect(created.subOrderCount).toBe(2);
      expect(created.subOrders).toEqual([
        { code: `${created.number}-1`, refN: 'GEN-SUB-1', palletQty: 4, flags: [] },
        { code: `${created.number}-2`, refN: 'GEN-SUB-2', palletQty: 8, flags: [] },
      ]);
    });

    it('produces a DRAFT-00N number and DRAFT status when asDraft is true', async () => {
      const created = await ordersService.createOrder(
        {
          type: 'CROSS_DOCK',
          hubCode: hubA.code,
          refN: 'GEN-DRAFT-1',
          scheduledAt: now.toISOString(),
          declaredQty: 1,
          unitType: 'STANDARD',
          services: [],
          asDraft: true,
        },
        user,
      );
      createdOrderIds.push((await prisma.order.findUniqueOrThrow({ where: { number: created.number } })).id);

      expect(created.number).toMatch(/^DRAFT-\d{3}$/);
      expect(created.status).toBe('DRAFT');
      expect(created.isDraft).toBe(true);
    });
  });
});
