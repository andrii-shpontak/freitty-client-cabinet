import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  createSupplyInputSchema,
  sharedOrderDtoSchema,
  type OrderStatus,
  type PipelineColumnDto,
  type PipelineQuery,
  type PipelineResponse,
} from '@freitty/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../config/env.schema';
import { testEnv } from '../config/env.fixture';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { SHARE_TOKEN_AUDIENCE } from './order-share-token';
import { OrdersService } from './orders.service';

// Integration tests against the real seeded Postgres instance (port 5435) — per project decision,
// GET /orders filtering/pagination/tabCounts and order-number generation are exactly the logic
// worth testing against a real DB rather than mocks. All fixtures below live under a dedicated
// test Company/Hub/Carrier/User set (ORDTEST_ prefix) so results never depend on seed row
// ordering or on the seed run having completed, and everything is torn down in afterAll.
describe('OrdersService (integration)', () => {
  const env = testEnv();
  const configService = new ConfigService<Env, true>(env);
  const prisma = new PrismaService(configService);
  const ordersService = new OrdersService(prisma, new JwtService({ secret: 'test-secret' }), configService);

  let companyId: string;
  let hubA: { id: string; code: string };
  let hubB: { id: string; code: string };
  let carrierId: string;
  let user: AuthenticatedUser;
  let dispatcher: AuthenticatedUser;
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

    const dispatcherRow = await prisma.user.create({
      data: {
        email: 'ordtest-dispatcher@test.local',
        name: 'ORDTEST Dispatcher',
        shortCode: 'OT2',
        role: 'DISPATCHER',
        companyId,
      },
    });
    dispatcher = { id: dispatcherRow.id, email: dispatcherRow.email, role: dispatcherRow.role, companyId };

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

  // --- Status transitions, supplies, chat, share ------------------------------

  describe('changeStatus', () => {
    const createdOrderIds: string[] = [];

    async function makeOrder(
      overrides: { type?: 'CROSS_DOCK' | 'CONSOLIDATION'; status?: 'DRAFT' | 'READY' | 'IN_PROGRESS' | 'CONSOLIDATED' | 'IN_TRANSIT' | 'DECONSOLIDATED' | 'CLOSED'; number: string },
    ) {
      const order = await prisma.order.create({
        data: {
          companyId,
          createdById: user.id,
          unitType: 'STANDARD',
          number: overrides.number,
          type: overrides.type ?? 'CROSS_DOCK',
          status: overrides.status ?? 'READY',
          hubId: hubA.id,
          refN: `${overrides.number}-REF`,
          scheduledAt: now,
          declaredQty: 4,
        },
      });
      createdOrderIds.push(order.id);
      return order;
    }

    afterAll(async () => {
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    });

    it('advances one step along the cross-dock flow and records a STATUS_CHANGED event', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-001', status: 'READY' });
      const updated = await ordersService.changeStatus(order.number, { status: 'IN_PROGRESS' }, user);
      expect(updated.status).toBe('IN_PROGRESS');

      const timeline = await ordersService.getTimeline(order.number, companyId);
      expect(timeline[0]).toMatchObject({ kind: 'STATUS_CHANGED', label: 'Status changed to In Progress' });
    });

    it('lets a cross-dock order skip CONSOLIDATED and go straight to IN_TRANSIT', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-002', status: 'IN_PROGRESS' });
      await expect(ordersService.changeStatus(order.number, { status: 'CONSOLIDATED' }, user)).rejects.toThrow(
        /does not apply to a cross-dock order/,
      );
      const updated = await ordersService.changeStatus(order.number, { status: 'IN_TRANSIT' }, user);
      expect(updated.status).toBe('IN_TRANSIT');
    });

    it('requires a consolidation order to pass through CONSOLIDATED', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-003', type: 'CONSOLIDATION', status: 'IN_PROGRESS' });
      await expect(ordersService.changeStatus(order.number, { status: 'IN_TRANSIT' }, user)).rejects.toThrow(
        /the next step is Consolidated/,
      );
      const updated = await ordersService.changeStatus(order.number, { status: 'CONSOLIDATED' }, user);
      expect(updated.status).toBe('CONSOLIDATED');
    });

    it('rejects skipping ahead, moving backwards, and re-setting the same status', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-004', status: 'IN_PROGRESS' });
      await expect(ordersService.changeStatus(order.number, { status: 'CLOSED' }, user)).rejects.toThrow(/next step/);
      await expect(ordersService.changeStatus(order.number, { status: 'READY' }, user)).rejects.toThrow(/next step/);
      await expect(ordersService.changeStatus(order.number, { status: 'IN_PROGRESS' }, user)).rejects.toThrow(
        /already In Progress/,
      );
    });

    it('refuses to move a CLOSED order any further', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-005', status: 'CLOSED' });
      await expect(ordersService.changeStatus(order.number, { status: 'IN_TRANSIT' }, user)).rejects.toThrow(
        /cannot be moved further/,
      );
    });

    it('promotes a DRAFT into the FR sequence and renumbers its sub-orders, for either role', async () => {
      const draft = await prisma.order.create({
        data: {
          companyId,
          createdById: user.id,
          unitType: 'STANDARD',
          number: 'DRAFT-STAT-01',
          type: 'CONSOLIDATION',
          status: 'DRAFT',
          hubId: hubA.id,
          scheduledAt: now,
          declaredQty: 9,
          subOrders: {
            create: [
              { code: 'DRAFT-STAT-01-1', refN: 'STATSUB-1', palletQty: 3, sortIndex: 0 },
              { code: 'DRAFT-STAT-01-2', refN: 'STATSUB-2', palletQty: 6, sortIndex: 1 },
            ],
          },
        },
      });
      createdOrderIds.push(draft.id);

      const promoted = await ordersService.changeStatus(draft.number, { status: 'READY' }, dispatcher);
      expect(promoted.status).toBe('READY');
      expect(promoted.number).toMatch(/^FR\d{6}$/);
      expect(promoted.subOrders.map((s) => s.code)).toEqual([`${promoted.number}-1`, `${promoted.number}-2`]);
    });

    it('forbids a DISPATCHER any transition other than DRAFT -> READY, while an ADMIN may make it', async () => {
      const order = await makeOrder({ number: 'TESTSTAT-006', status: 'READY' });
      await expect(ordersService.changeStatus(order.number, { status: 'IN_PROGRESS' }, dispatcher)).rejects.toThrow(
        /role may only move an order/,
      );

      const stillReady = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(stillReady.status).toBe('READY');

      const updated = await ordersService.changeStatus(order.number, { status: 'IN_PROGRESS' }, user);
      expect(updated.status).toBe('IN_PROGRESS');
    });
  });

  describe('comments, operations and supplies', () => {
    let orderNumber: string;
    let orderId: string;

    beforeAll(async () => {
      const order = await prisma.order.create({
        data: {
          companyId,
          createdById: user.id,
          unitType: 'STANDARD',
          number: 'TESTADD-001',
          type: 'CROSS_DOCK',
          status: 'IN_PROGRESS',
          hubId: hubA.id,
          refN: 'TESTADD-REF',
          scheduledAt: now,
          declaredQty: 12,
        },
      });
      orderNumber = order.number;
      orderId = order.id;
    });

    afterAll(async () => {
      await prisma.order.delete({ where: { id: orderId } });
    });

    it('returns comments chronologically and logs a NOTE_ADDED event', async () => {
      await ordersService.addComment(orderNumber, { body: 'First note' }, user);
      await ordersService.addComment(orderNumber, { body: 'Second note' }, dispatcher);

      const comments = await ordersService.getComments(orderNumber, companyId);
      expect(comments.map((c) => c.body)).toEqual(['First note', 'Second note']);
      expect(comments[1]?.author.shortCode).toBe('OT2');

      const timeline = await ordersService.getTimeline(orderNumber, companyId);
      expect(timeline.filter((entry) => entry.kind === 'NOTE_ADDED')).toHaveLength(2);
    });

    it('appends an operation with the next sortIndex and safe defaults', async () => {
      const first = await ordersService.addOperation(
        orderNumber,
        { kind: 'UNLOADING', qty: 3, unitType: 'STANDARD' },
        user,
      );
      expect(first.operations).toHaveLength(1);
      expect(first.operations[0]).toMatchObject({ kind: 'UNLOADING', qty: 3, billable: false });

      const second = await ordersService.addOperation(
        orderNumber,
        { kind: 'LOADING', qty: 5, unitType: 'XL', billable: true },
        user,
      );
      expect(second.operations.map((op) => op.kind)).toEqual(['UNLOADING', 'LOADING']);

      const rows = await prisma.operation.findMany({ where: { orderId }, orderBy: { sortIndex: 'asc' } });
      expect(rows.map((row) => row.sortIndex)).toEqual([0, 1]);
    });

    it('computes lineTotalCents server-side and ignores a client-supplied total', async () => {
      // The schema strips unknown keys, so a forged lineTotalCents never even reaches the service.
      const parsed = createSupplyInputSchema.parse({
        sku: 'STRAP-2IN',
        category: 'SECUREMENT',
        qty: 4,
        unitPriceCents: 250,
        lineTotalCents: 1,
      });
      expect(parsed).not.toHaveProperty('lineTotalCents');

      const detail = await ordersService.addSupply(orderNumber, parsed, companyId);
      const supply = detail.supplies.find((s) => s.sku === 'STRAP-2IN');
      expect(supply?.lineTotalCents).toBe(1000);
      expect(detail.supplySubtotalCents).toBe(1000);
      expect(detail.totals.totalCents).toBe(1000);
    });

    it('keeps Order.totalCents in step with the supply subtotal', async () => {
      await ordersService.addSupply(
        orderNumber,
        { sku: 'CORNER-48', category: 'EDGE_PROTECT', qty: 10, unitPriceCents: 130 },
        companyId,
      );
      const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      expect(order.totalCents).toBe(1000 + 1300);
    });
  });

  describe('pipeline', () => {
    function pipelineQuery(overrides: Partial<PipelineQuery> = {}): PipelineQuery {
      return { tab: 'all', hub: 'ALL', dateRange: 'ALL_TIME', status: 'ANY', ...overrides };
    }

    function column(pipeline: PipelineResponse, status: OrderStatus): PipelineColumnDto {
      const found = pipeline.columns.find((candidate) => candidate.status === status);
      if (!found) throw new Error(`No ${status} column on the board`);
      return found;
    }

    const numbersIn = (pipeline: PipelineResponse, status: OrderStatus) =>
      column(pipeline, status).orders.map((order) => order.number);

    it('returns the seven board columns in order with true totals', async () => {
      const pipeline = await ordersService.getPipeline(pipelineQuery(), user);
      expect(pipeline.columns.map((column) => column.status)).toEqual([
        'DRAFT',
        'READY',
        'IN_PROGRESS',
        'CONSOLIDATED',
        'IN_TRANSIT',
        'DECONSOLIDATED',
        'CLOSED',
      ]);
      expect(pipeline.columns.map((column) => column.label)).toEqual([
        'Draft',
        'Ready',
        'In Progress',
        'Consolidated',
        'In Transit',
        'Deconsolidated',
        'Closed',
      ]);

      for (const column of pipeline.columns) {
        const expected = await prisma.order.count({ where: { companyId, status: column.status } });
        expect(column.total).toBe(expected);
        expect(column.orders.length).toBeLessThanOrEqual(column.total);
        expect(column.orders.every((order) => order.status === column.status)).toBe(true);
      }
    });

    it('narrows both the cards and the column totals by the list date range', async () => {
      const allTime = await ordersService.getPipeline(pipelineQuery(), user);
      const recent = await ordersService.getPipeline(pipelineQuery({ dateRange: 'LAST_30_DAYS' }), user);

      // o3 is scheduled 40 days ago, o5 two days ago: only o3 falls out of the window.
      expect(column(allTime, 'CLOSED').total).toBe(2);
      expect(numbersIn(allTime, 'CLOSED').sort()).toEqual(['TESTORD-003', 'TESTORD-005']);
      expect(column(recent, 'CLOSED').total).toBe(1);
      expect(numbersIn(recent, 'CLOSED')).toEqual(['TESTORD-005']);
    });

    it('restricts the board to the active tab bucket', async () => {
      const board = await ordersService.getPipeline(pipelineQuery({ tab: 'crossDock' }), user);

      // o6 is cross-dock too but carries MISSING_PHOTO, so it belongs to "alerts", not here.
      expect(numbersIn(board, 'READY')).toEqual(['TESTORD-001']);
      expect(numbersIn(board, 'IN_PROGRESS')).toEqual(['TESTORD-002']);
      expect(numbersIn(board, 'CLOSED')).toEqual(['TESTORD-003']);
      expect(numbersIn(board, 'DRAFT')).toEqual([]);
    });

    it('applies the topbar search, sub-order Ref N included', async () => {
      const board = await ordersService.getPipeline(pipelineQuery({ q: 'TESTSUB-201' }), user);

      expect(board.columns.flatMap((entry) => entry.orders).map((order) => order.number)).toEqual(['TESTORD-004']);
      expect(column(board, 'IN_PROGRESS').total).toBe(1);
      expect(board.columns.reduce((sum, entry) => sum + entry.total, 0)).toBe(1);
    });

    it('empties a column the status filter contradicts instead of letting one status win', async () => {
      const board = await ordersService.getPipeline(pipelineQuery({ status: 'NEW' }), user);

      expect(numbersIn(board, 'READY')).toEqual(['TESTORD-001']);
      expect(column(board, 'IN_PROGRESS')).toMatchObject({ total: 0, orders: [] });
      expect(column(board, 'CLOSED')).toMatchObject({ total: 0, orders: [] });
    });
  });

  describe('share links and the public shared order', () => {
    let orderId: string;
    let orderNumber: string;

    beforeAll(async () => {
      const order = await prisma.order.create({
        data: {
          companyId,
          createdById: user.id,
          unitType: 'STANDARD',
          number: 'TESTSHARE-001',
          type: 'CONSOLIDATION',
          status: 'IN_TRANSIT',
          hubId: hubA.id,
          scheduledAt: now,
          declaredQty: 11,
          destination: 'Buffalo, NY',
          customerName: 'Confidential Customer Inc',
          warehouseNote: 'Internal: pallet 3 damaged',
          totalCents: 123456,
          carrierId,
          subOrders: { create: [{ code: 'TESTSHARE-001-1', refN: 'SHARESUB-1', palletQty: 11, sortIndex: 0 }] },
        },
      });
      orderId = order.id;
      orderNumber = order.number;
    });

    afterAll(async () => {
      await prisma.order.delete({ where: { id: orderId } });
    });

    it('builds share links on PUBLIC_WEB_ORIGIN when it is set, trailing slash and all', async () => {
      const pinned = new OrdersService(
        prisma,
        new JwtService({ secret: 'test-secret' }),
        new ConfigService<Env, true>({
          ...env,
          CORS_ORIGINS: ['https://api-admin.example.com', 'https://cabinet.example.com'],
          PUBLIC_WEB_ORIGIN: 'https://cabinet.example.com/',
        }),
      );

      const link = await pinned.createShareLink(orderNumber, companyId);

      // Not https://api-admin.example.com — the whitelist order must not decide this.
      expect(link.url.startsWith('https://cabinet.example.com/share/')).toBe(true);
    });

    it('mints an expiring link whose URL uses the web origin and carries an SVG QR code', async () => {
      // PUBLIC_WEB_ORIGIN is empty on this fixture, so this also covers the CORS fallback.
      const link = await ordersService.createShareLink(orderNumber, companyId);
      expect(link.url.startsWith('http://localhost:5173/share/')).toBe(true);
      expect(link.qrSvg.trimStart().startsWith('<?xml') || link.qrSvg.trimStart().startsWith('<svg')).toBe(true);
      expect(link.qrSvg).toContain('</svg>');
      expect(new Date(link.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('resolves a valid token to a payload with no money, people or note fields', async () => {
      const link = await ordersService.createShareLink(orderNumber, companyId);
      const token = link.url.split('/share/')[1]!;
      const shared = await ordersService.getSharedOrder(token);

      expect(sharedOrderDtoSchema.parse(shared)).toEqual(shared);
      // Zod strips unknowns rather than rejecting them, so the key list is what proves the
      // projection leaks nothing extra.
      expect(Object.keys(shared).sort()).toEqual(
        [
          'carrierLabel',
          'destination',
          'hubName',
          'number',
          'qtyLabel',
          'refN',
          'scheduledAt',
          'status',
          'subOrders',
          'trailerSummary',
          'type',
        ].sort(),
      );
      const serialized = JSON.stringify(shared);
      expect(serialized).not.toContain('Confidential Customer Inc');
      expect(serialized).not.toContain('Internal: pallet 3 damaged');
      expect(serialized).not.toContain('123456');
      expect(shared.subOrders.map((s) => s.code)).toEqual(['TESTSHARE-001-1']);
    });

    it('404s a share token signed with the wrong secret', async () => {
      const foreign = new JwtService({ secret: 'not-the-app-secret' }).sign(
        { sub: orderId, number: orderNumber },
        { audience: SHARE_TOKEN_AUDIENCE, expiresIn: 3600 },
      );
      await expect(ordersService.getSharedOrder(foreign)).rejects.toThrow(/invalid or has expired/);
    });

    it('404s an expired share token', async () => {
      const expired = new JwtService({ secret: 'test-secret' }).sign(
        { sub: orderId, number: orderNumber },
        { audience: SHARE_TOKEN_AUDIENCE, expiresIn: -60 },
      );
      await expect(ordersService.getSharedOrder(expired)).rejects.toThrow(/invalid or has expired/);
    });

    it('404s an access token replayed as a share token', async () => {
      const accessToken = new JwtService({ secret: 'test-secret' }).sign(
        { sub: user.id, email: user.email, role: user.role, companyId },
        { expiresIn: '15m' },
      );
      await expect(ordersService.getSharedOrder(accessToken)).rejects.toThrow(/invalid or has expired/);
    });
  });

  describe('BOL PDF', () => {
    it('renders a real PDF document for a consolidation order', async () => {
      const result = await ordersService.buildBol('TESTORD-004', companyId);
      expect(result.filename).toBe('bol-TESTORD-004.pdf');
      expect(Buffer.from(result.bytes).subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(result.bytes.byteLength).toBeGreaterThan(1000);
    });
  });

  // Guards findOrderScoped (see its doc comment): every by-number entry point must 404 for
  // a caller from another company, not just the list.
  describe('cross-company access', () => {
    let otherCompanyId: string;
    let otherUser: AuthenticatedUser;
    let foreignNumber: string;
    let foreignId: string;
    let foreignDraftNumber: string;

    beforeAll(async () => {
      const company = await prisma.company.create({ data: { name: 'ORDTEST Other Co' } });
      otherCompanyId = company.id;

      const owner = await prisma.user.create({
        data: {
          email: 'ordtest-other@test.local',
          name: 'ORDTEST Other Admin',
          shortCode: 'OT3',
          role: 'ADMIN',
          companyId: otherCompanyId,
        },
      });
      otherUser = { id: owner.id, email: owner.email, role: owner.role, companyId: otherCompanyId };

      const foreign = await prisma.order.create({
        data: {
          companyId: otherCompanyId,
          createdById: owner.id,
          unitType: 'STANDARD',
          number: 'TESTIDOR-001',
          type: 'CROSS_DOCK',
          status: 'IN_PROGRESS',
          hubId: hubA.id,
          refN: 'TESTIDOR-REF',
          scheduledAt: now,
          declaredQty: 6,
        },
      });
      foreignNumber = foreign.number;
      foreignId = foreign.id;

      const foreignDraft = await prisma.order.create({
        data: {
          companyId: otherCompanyId,
          createdById: owner.id,
          unitType: 'STANDARD',
          number: 'TESTIDOR-DRAFT-01',
          type: 'CROSS_DOCK',
          status: 'DRAFT',
          hubId: hubA.id,
          refN: 'TESTIDOR-DRAFT-REF',
          scheduledAt: now,
          declaredQty: 2,
        },
      });
      foreignDraftNumber = foreignDraft.number;
    });

    afterAll(async () => {
      await prisma.order.deleteMany({ where: { companyId: otherCompanyId } });
      await prisma.user.deleteMany({ where: { companyId: otherCompanyId } });
      await prisma.company.delete({ where: { id: otherCompanyId } });
    });

    it('never lists or counts another company\'s order', async () => {
      const result = await ordersService.listOrders(baseQuery({ q: 'TESTIDOR' }), user);
      expect(result.items).toEqual([]);
      expect(result.total).toBe(0);

      const board = await ordersService.getPipeline({ tab: 'all', hub: 'ALL', dateRange: 'ALL_TIME', status: 'ANY', q: 'TESTIDOR' }, user);
      expect(board.columns.flatMap((entry) => entry.orders)).toEqual([]);
    });

    it('404s every read addressed by a foreign order number', async () => {
      await expect(ordersService.getOrderDetail(foreignNumber, companyId)).rejects.toThrow(NotFoundException);
      await expect(ordersService.getTimeline(foreignNumber, companyId)).rejects.toThrow(NotFoundException);
      await expect(ordersService.getComments(foreignNumber, companyId)).rejects.toThrow(NotFoundException);
      await expect(ordersService.buildBol(foreignNumber, companyId)).rejects.toThrow(NotFoundException);
    });

    it('404s every write addressed by a foreign order number, and writes nothing', async () => {
      await expect(ordersService.addComment(foreignNumber, { body: 'leaked' }, user)).rejects.toThrow(NotFoundException);
      await expect(
        ordersService.addOperation(foreignNumber, { kind: 'UNLOADING', qty: 1, unitType: 'STANDARD' }, user),
      ).rejects.toThrow(NotFoundException);
      await expect(
        ordersService.addSupply(foreignNumber, { sku: 'STRAP-2IN', category: 'SECUREMENT', qty: 1, unitPriceCents: 100 }, companyId),
      ).rejects.toThrow(NotFoundException);
      await expect(ordersService.changeStatus(foreignNumber, { status: 'IN_TRANSIT' }, user)).rejects.toThrow(NotFoundException);
      await expect(ordersService.updateOrder(foreignDraftNumber, { refN: 'hijacked' }, user)).rejects.toThrow(NotFoundException);
      await expect(ordersService.submitOrder(foreignDraftNumber, user)).rejects.toThrow(NotFoundException);

      const untouched = await prisma.order.findUniqueOrThrow({
        where: { id: foreignId },
        include: { comments: true, operations: true, supplies: true, events: true },
      });
      expect(untouched.status).toBe('IN_PROGRESS');
      expect(untouched.totalCents).toBe(0);
      expect([untouched.comments, untouched.operations, untouched.supplies, untouched.events].map((rows) => rows.length)).toEqual([
        0, 0, 0, 0,
      ]);

      const draftUntouched = await prisma.order.findFirstOrThrow({ where: { number: foreignDraftNumber } });
      expect(draftUntouched.status).toBe('DRAFT');
      expect(draftUntouched.refN).toBe('TESTIDOR-DRAFT-REF');
    });

    it('mints a share link only for the issuing company, and the public link still resolves', async () => {
      await expect(ordersService.createShareLink(foreignNumber, companyId)).rejects.toThrow(NotFoundException);

      const link = await ordersService.createShareLink(foreignNumber, otherCompanyId);
      const token = link.url.split('/share/')[1]!;
      const shared = await ordersService.getSharedOrder(token);
      expect(shared.number).toBe(foreignNumber);
    });

    it('still serves the order to its own company, so the 404 is the scope and not a broken fixture', async () => {
      const detail = await ordersService.getOrderDetail(foreignNumber, otherCompanyId);
      expect(detail.number).toBe(foreignNumber);
      expect(await ordersService.getComments(foreignNumber, otherCompanyId)).toEqual([]);
      const promoted = await ordersService.submitOrder(foreignDraftNumber, otherUser);
      expect(promoted.status).toBe('READY');
    });
  });
});
