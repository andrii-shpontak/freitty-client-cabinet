import { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

// Integration tests against the real Postgres instance (port 5435), per project decision —
// dashboard aggregation is one of the few things that must be tested against a real DB.
// Each describe block owns a dedicated Company/Hub/User fixture set (DASHTEST_ prefix) so
// results never depend on the shared demo seed's row counts, exact dates, or whether that
// seed has finished running — everything here is self-contained and torn down in afterAll.
//
// `anchorNoon` is a fixed noon-UTC "today" used to build every fixture timestamp by whole-day
// offsets. Noon keeps every offset safely away from the service's own midnight bucket
// boundaries, so `daysAgo(n)` lands in exactly the CW bucket the math below predicts — and
// stays within the same calendar day as the service's own `new Date()` reference point.
const anchorNoon = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate(), 12));
const daysAgo = (n: number) => new Date(anchorNoon.getTime() - n * 24 * 60 * 60 * 1000);

function buildPrisma(): PrismaService {
  return new PrismaService(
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
}

interface CompanyFixture {
  companyId: string;
  hubId: string;
  createdById: string;
}

async function createCompanyFixture(prisma: PrismaService, tag: string): Promise<CompanyFixture> {
  const company = await prisma.company.create({ data: { name: `DASHTEST ${tag} Co` } });
  const hub = await prisma.hub.create({
    data: { code: `DASHTEST_${tag}`, name: `DASHTEST ${tag} Hub`, province: 'ON', city: 'Markham', address: '1 Test St' },
  });
  const user = await prisma.user.create({
    data: { email: `dashtest-${tag.toLowerCase()}@test.local`, name: `DASHTEST ${tag}`, shortCode: 'DT1', role: 'ADMIN', companyId: company.id },
  });
  return { companyId: company.id, hubId: hub.id, createdById: user.id };
}

async function teardownCompanyFixture(prisma: PrismaService, fixture: CompanyFixture): Promise<void> {
  await prisma.order.deleteMany({ where: { companyId: fixture.companyId } });
  await prisma.hub.delete({ where: { id: fixture.hubId } });
  await prisma.user.deleteMany({ where: { companyId: fixture.companyId } });
  await prisma.company.delete({ where: { id: fixture.companyId } });
}

describe('DashboardService (integration)', () => {
  const prisma = buildPrisma();
  const dashboardService = new DashboardService(prisma);

  beforeAll(async () => {
    await prisma.onModuleInit();
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  describe('getSummary', () => {
    let fixture: CompanyFixture;

    beforeAll(async () => {
      fixture = await createCompanyFixture(prisma, 'Summary');
      const base = { companyId: fixture.companyId, createdById: fixture.createdById, hubId: fixture.hubId, unitType: 'STANDARD' as const, declaredQty: 10 };

      // In-flight orders (7 total; 4 scheduled inside the last 7 days).
      await prisma.order.create({ data: { ...base, number: 'DASHTEST-S-A1', type: 'CROSS_DOCK', status: 'READY', scheduledAt: daysAgo(0) } });
      await prisma.order.create({ data: { ...base, number: 'DASHTEST-S-A2', type: 'CROSS_DOCK', status: 'IN_PROGRESS', scheduledAt: daysAgo(3) } });
      await prisma.order.create({ data: { ...base, number: 'DASHTEST-S-A3', type: 'CROSS_DOCK', status: 'IN_TRANSIT', scheduledAt: daysAgo(9) } });
      await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-AW1', type: 'CROSS_DOCK', status: 'READY', scheduledAt: daysAgo(1), flags: ['AWAITING_ACTION'] },
      });
      await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-AW2', type: 'CROSS_DOCK', status: 'CONSOLIDATED', scheduledAt: daysAgo(8), flags: ['AWAITING_ACTION'] },
      });
      await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-AL1', type: 'CROSS_DOCK', status: 'IN_PROGRESS', scheduledAt: daysAgo(2), flags: ['MISSING_PHOTO'] },
      });
      await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-QD1', type: 'CROSS_DOCK', status: 'DECONSOLIDATED', scheduledAt: daysAgo(20), flags: ['QTY_DELTA'] },
      });

      // Draft — must not count toward activeOrders, completed, or needAttention.
      await prisma.order.create({ data: { ...base, number: 'DASHTEST-S-DRAFT', type: 'CROSS_DOCK', status: 'DRAFT', scheduledAt: daysAgo(0) } });

      // Closed orders — c1/c2/c3 each get a LOADING operation below, c4 does not. "completed"
      // is a finished LOADING op, not order status, so a CLOSED order without one must not count.
      const c1 = await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-C1', type: 'CROSS_DOCK', status: 'CLOSED', scheduledAt: daysAgo(5), paidAt: daysAgo(5), totalCents: 1000 },
      });
      const c2 = await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-C2', type: 'CROSS_DOCK', status: 'CLOSED', scheduledAt: daysAgo(20), paidAt: daysAgo(20), totalCents: 1000 },
      });
      const c3 = await prisma.order.create({
        data: { ...base, number: 'DASHTEST-S-C3', type: 'CROSS_DOCK', status: 'CLOSED', scheduledAt: daysAgo(45), paidAt: daysAgo(45), totalCents: 1000 },
      });
      await prisma.order.create({
        data: {
          ...base,
          number: 'DASHTEST-S-C4',
          type: 'CROSS_DOCK',
          status: 'CLOSED',
          scheduledAt: daysAgo(100),
          paidAt: daysAgo(100),
          totalCents: 1000,
          flags: ['MISSING_PHOTO'],
        },
      });

      // LOADING ops: 2 inside the current 30-day window (c1, c2), 1 inside the previous
      // 30-day window (c3). c4 gets none (it exists only to prove closed alerts are excluded).
      await prisma.operation.create({
        data: { orderId: c1.id, kind: 'LOADING', qty: 5, unitType: 'STANDARD', appliedAt: daysAgo(5), sortIndex: 0 },
      });
      await prisma.operation.create({
        data: { orderId: c2.id, kind: 'LOADING', qty: 5, unitType: 'STANDARD', appliedAt: daysAgo(20), sortIndex: 0 },
      });
      await prisma.operation.create({
        data: { orderId: c3.id, kind: 'LOADING', qty: 5, unitType: 'STANDARD', appliedAt: daysAgo(45), sortIndex: 0 },
      });
    });

    afterAll(async () => {
      await teardownCompanyFixture(prisma, fixture);
    });

    it('counts in-flight orders and the ones newly scheduled this week', async () => {
      const summary = await dashboardService.getSummary(fixture.companyId, 30);
      expect(summary.activeOrders).toEqual({ value: 7, deltaLabel: '4 this week', direction: 'up' });
    });

    it('counts finished LOADING operations in the period and compares against the prior period', async () => {
      const summary = await dashboardService.getSummary(fixture.companyId, 30);
      // recent (0-30d): c1, c2 = 2 loads. prior (30-60d): c3 = 1 load. -> +1.
      expect(summary.completed).toEqual({ value: 2, deltaLabel: '1 more than last month', direction: 'up' });
    });

    it('sums awaiting-action orders plus one alert per MISSING_PHOTO order, excluding closed ones', async () => {
      const summary = await dashboardService.getSummary(fixture.companyId, 30);
      expect(summary.needAttention).toEqual({
        value: 3,
        awaitingAction: 2,
        alerts: [{ orderNumber: 'DASHTEST-S-AL1', reason: 'photo missing' }],
      });
    });
  });

  describe('getActivity', () => {
    let fixture: CompanyFixture;

    beforeAll(async () => {
      fixture = await createCompanyFixture(prisma, 'Activity');
      const base = { companyId: fixture.companyId, createdById: fixture.createdById, hubId: fixture.hubId, unitType: 'STANDARD' as const, declaredQty: 10, type: 'CROSS_DOCK' as const, status: 'CLOSED' as const };

      // Every fixture order gets a Payment (drives spendCents); most also get a LOADING
      // Operation (drives completedOrders) — c2 deliberately does not, to prove the two
      // measures are independent: a paid order with no finished load must not count as completed.
      //
      // day 3  -> CW bucket W10 (offsets 0-6)
      // day 10 -> CW bucket W9  (offsets 7-13)
      // day 17 -> CW bucket W8  (offsets 14-20) — payment only, no LOADING op.
      // day 24 -> CW bucket W7  (offsets 21-27) — the single largest payment, so W7 must win.
      // day 31 -> CW bucket W6  (offsets 28-34)
      // day 45 -> CW bucket W4  (offsets 42-48)
      const orders: { number: string; day: number; amountCents: number; withLoad: boolean }[] = [
        { number: 'DASHTEST-ACT-C1', day: 3, amountCents: 100_000, withLoad: true },
        { number: 'DASHTEST-ACT-C6', day: 10, amountCents: 20_000, withLoad: true },
        { number: 'DASHTEST-ACT-C2', day: 17, amountCents: 100_000, withLoad: false },
        { number: 'DASHTEST-ACT-C3', day: 24, amountCents: 500_000, withLoad: true },
        { number: 'DASHTEST-ACT-C4', day: 31, amountCents: 50_000, withLoad: true },
        { number: 'DASHTEST-ACT-C5', day: 45, amountCents: 50_000, withLoad: true },
      ];
      for (const o of orders) {
        const order = await prisma.order.create({
          data: { ...base, number: o.number, scheduledAt: daysAgo(o.day), paidAt: daysAgo(o.day), totalCents: o.amountCents },
        });
        await prisma.payment.create({
          data: { orderId: order.id, companyId: fixture.companyId, amountCents: o.amountCents, paidAt: daysAgo(o.day) },
        });
        if (o.withLoad) {
          await prisma.operation.create({
            data: { orderId: order.id, kind: 'LOADING', qty: 5, unitType: 'STANDARD', appliedAt: daysAgo(o.day), sortIndex: 0 },
          });
        }
      }
    });

    afterAll(async () => {
      await teardownCompanyFixture(prisma, fixture);
    });

    it('returns 10 ordered W1..W10 buckets for CW granularity, with spend and completed loads counted independently', async () => {
      const activity = await dashboardService.getActivity(fixture.companyId, 'CW');
      expect(activity.granularity).toBe('CW');
      expect(activity.buckets).toHaveLength(10);
      expect(activity.buckets.map((b) => b.label)).toEqual(['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10']);

      const byLabel = Object.fromEntries(activity.buckets.map((b) => [b.label, b]));
      expect(byLabel.W10).toEqual({ label: 'W10', completedOrders: 1, spendCents: 100_000 });
      expect(byLabel.W9).toEqual({ label: 'W9', completedOrders: 1, spendCents: 20_000 });
      // W8: a Payment exists but no LOADING operation was ever applied — spend is real,
      // completed load count is not. This is the decoupling the "completed" redefinition needs.
      expect(byLabel.W8).toEqual({ label: 'W8', completedOrders: 0, spendCents: 100_000 });
      expect(byLabel.W7).toEqual({ label: 'W7', completedOrders: 1, spendCents: 500_000 });
      expect(byLabel.W6).toEqual({ label: 'W6', completedOrders: 1, spendCents: 50_000 });
      expect(byLabel.W4).toEqual({ label: 'W4', completedOrders: 1, spendCents: 50_000 });
      expect(byLabel.W1).toEqual({ label: 'W1', completedOrders: 0, spendCents: 0 });
    });

    it('picks the highest-spend bucket as best and computes totals/average across all buckets', async () => {
      const activity = await dashboardService.getActivity(fixture.companyId, 'CW');
      expect(activity.summary.bestBucketLabel).toBe('W7');
      expect(activity.summary.bestBucketSpendCents).toBe(500_000);
      // completedTotal counts LOADING ops only (5, not 6 — W8's payment-only order is excluded).
      expect(activity.summary.completedTotal).toBe(5);
      expect(activity.summary.spendTotalCents).toBe(820_000);
      expect(activity.summary.avgPerOrderCents).toBe(164_000);
    });

    it('computes completedDeltaPct as recent-4-weeks completed loads vs the previous 4 weeks, independent of granularity', async () => {
      // recent (0-27d) loads: C1(d3), C6(d10), C3(d24) = 3 (C2's d17 payment has no load).
      // previous (28-55d) loads: C4(d31), C5(d45) = 2. (3-2)/2 = +50%.
      const activity = await dashboardService.getActivity(fixture.companyId, 'CW');
      expect(activity.summary.completedDeltaPct).toBe(50);
    });

    it('produces the expected bucket count for the other granularities', async () => {
      expect((await dashboardService.getActivity(fixture.companyId, 'DAY')).buckets).toHaveLength(14);
      expect((await dashboardService.getActivity(fixture.companyId, 'MONTH')).buckets).toHaveLength(6);
      expect((await dashboardService.getActivity(fixture.companyId, 'QUARTER')).buckets).toHaveLength(4);
    });
  });

  describe('zero-state guards', () => {
    let fixture: CompanyFixture;

    beforeAll(async () => {
      fixture = await createCompanyFixture(prisma, 'Empty');
    });

    afterAll(async () => {
      await teardownCompanyFixture(prisma, fixture);
    });

    it('returns all-zero KPIs for a company with no orders, without erroring', async () => {
      const summary = await dashboardService.getSummary(fixture.companyId, 30);
      expect(summary.activeOrders).toEqual({ value: 0, deltaLabel: '0 this week', direction: 'flat' });
      expect(summary.completed).toEqual({ value: 0, deltaLabel: 'same as last month', direction: 'flat' });
      expect(summary.needAttention).toEqual({ value: 0, awaitingAction: 0, alerts: [] });
    });

    it('guards avgPerOrderCents against divide-by-zero when nothing has completed', async () => {
      const activity = await dashboardService.getActivity(fixture.companyId, 'CW');
      expect(activity.buckets).toHaveLength(10);
      expect(activity.buckets.every((b) => b.completedOrders === 0 && b.spendCents === 0)).toBe(true);
      expect(activity.summary.completedTotal).toBe(0);
      expect(activity.summary.spendTotalCents).toBe(0);
      expect(activity.summary.avgPerOrderCents).toBe(0);
      expect(activity.summary.completedDeltaPct).toBe(0);
      expect(activity.summary.bestBucketSpendCents).toBe(0);
    });
  });
});
