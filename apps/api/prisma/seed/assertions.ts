// Hard invariants for the order-list tab counters and dashboard KPIs that are
// directly countable from the seeded data. Throws on mismatch so a bad edit
// to the generators — or a stale date anchor — fails the seed loudly instead
// of shipping wrong numbers.
import type { Prisma } from '@prisma/client';
import { DAY_MS, SEED_NOW, weekNumberForDate } from './constants';

const ACTIVE_STATUSES = ['READY', 'IN_PROGRESS', 'CONSOLIDATED', 'IN_TRANSIT', 'DECONSOLIDATED'] as const;

function assertEqual(label: string, actual: number, expected: number) {
  if (actual !== expected) {
    throw new Error(`[seed] invariant failed: ${label} = ${actual}, expected ${expected}`);
  }
}

export async function assertSeedInvariants(tx: Prisma.TransactionClient) {
  const all = await tx.order.count();
  assertEqual('order tab "all"', all, 27);

  const drafts = await tx.order.count({ where: { status: 'DRAFT' } });
  const alerts = await tx.order.count({
    where: { status: { not: 'DRAFT' }, flags: { has: 'MISSING_PHOTO' } },
  });
  const crossDock = await tx.order.count({
    where: { status: { not: 'DRAFT' }, type: 'CROSS_DOCK', NOT: { flags: { has: 'MISSING_PHOTO' } } },
  });
  const consolidation = await tx.order.count({
    where: { status: { not: 'DRAFT' }, type: 'CONSOLIDATION', NOT: { flags: { has: 'MISSING_PHOTO' } } },
  });

  assertEqual('order tab "drafts"', drafts, 1);
  assertEqual('order tab "alerts"', alerts, 2);
  assertEqual('order tab "crossDock"', crossDock, 18);
  assertEqual('order tab "consolidation"', consolidation, 6);
  assertEqual('order tab partition sum', drafts + alerts + crossDock + consolidation, 27);

  const active = await tx.order.count({ where: { status: { in: [...ACTIVE_STATUSES] } } });
  assertEqual('dashboard Active Orders', active, 7);

  const awaitingAction = await tx.order.count({
    where: { status: { not: 'CLOSED' }, flags: { has: 'AWAITING_ACTION' } },
  });
  const activeMissingPhoto = await tx.order.count({
    where: { status: { not: 'CLOSED' }, flags: { has: 'MISSING_PHOTO' } },
  });
  assertEqual('dashboard Need Attention: awaiting action', awaitingAction, 2);
  assertEqual('dashboard Need Attention: alerts', activeMissingPhoto, 1);

  // "▲2 this week": exactly FR001383 (today) + FR001681 stay within the
  // trailing 7 days among *active* orders — every other active order is
  // pushed to -10 days or older (see named-orders.ts / generated-orders.ts).
  const sevenDaysAgo = new Date(SEED_NOW.getTime() - 7 * DAY_MS);
  const activeWithinTrailing7Days = await tx.order.count({
    where: {
      status: { in: [...ACTIVE_STATUSES] },
      scheduledAt: { gte: sevenDaysAgo, lte: SEED_NOW },
    },
  });
  assertEqual('Active orders within trailing 7 days ("this week")', activeWithinTrailing7Days, 2);

  // "Completed (30d)" is modeled as completed shipments (LOADING operations)
  // rather than closed-order count — see history.ts for why. Hard assertion:
  // the whole point of anchoring the seed to now() is that this must hold
  // against a live now(), not just the seed's internal clock.
  const thirtyDaysAgo = new Date(SEED_NOW.getTime() - 30 * DAY_MS);
  const completedLoads30d = await tx.operation.count({
    where: { kind: 'LOADING', appliedAt: { gte: thirtyDaysAgo, lte: SEED_NOW } },
  });
  assertEqual('Completed (30d) — LOADING operations in last 30 days', completedLoads30d, 24);

  // Activity chart: every CW bucket must have at least one LOADING operation
  // (no empty bars), and the trailing-4-weeks vs previous-4-weeks LOADING
  // count is the "completed" growth delta shown alongside the chart.
  const loadingOps = await tx.operation.findMany({
    where: { kind: 'LOADING' },
    select: { appliedAt: true },
  });
  const weekLoadingCounts = new Map<number, number>();
  for (let w = 1; w <= 10; w++) weekLoadingCounts.set(w, 0);
  for (const op of loadingOps) {
    const week = weekNumberForDate(op.appliedAt);
    if (week !== null) weekLoadingCounts.set(week, (weekLoadingCounts.get(week) ?? 0) + 1);
  }
  for (let w = 1; w <= 10; w++) {
    const count = weekLoadingCounts.get(w) ?? 0;
    if (count < 1) {
      throw new Error(
        `[seed] invariant failed: CW bucket W${w} has ${count} LOADING operations, expected >=1`,
      );
    }
  }

  const trailing4wLoads = [7, 8, 9, 10].reduce((sum, w) => sum + (weekLoadingCounts.get(w) ?? 0), 0);
  const previous4wLoads = [3, 4, 5, 6].reduce((sum, w) => sum + (weekLoadingCounts.get(w) ?? 0), 0);
  assertEqual('trailing-4-weeks LOADING count', trailing4wLoads, 24);
  // Not forced to exactly +18% — 24 vs an integer previous-4-weeks count
  // cannot land there exactly. 20 is the closest achievable (+20.0%; the
  // next integer, 21, gives +14.3%, further from the target). Asserted at
  // this real, deterministic value rather than a fudged one.
  assertEqual('previous-4-weeks LOADING count', previous4wLoads, 20);
  const completedGrowthPct = (trailing4wLoads / previous4wLoads - 1) * 100;

  // Spend trend: W7 is the single peak week, and (W7..W10) is ~+18% over
  // (W3..W6) — see generated-orders.ts for the per-order amount design.
  const payments = await tx.payment.findMany({ select: { amountCents: true, paidAt: true } });
  const weekTotals = new Map<number, number>();
  for (let w = 1; w <= 10; w++) weekTotals.set(w, 0);
  for (const payment of payments) {
    const week = weekNumberForDate(payment.paidAt);
    if (week !== null) weekTotals.set(week, (weekTotals.get(week) ?? 0) + payment.amountCents);
  }

  const maxSpend = Math.max(...weekTotals.values());
  const peakWeeks = [...weekTotals.entries()].filter(([, spend]) => spend === maxSpend).map(([w]) => w);
  if (peakWeeks.length !== 1 || peakWeeks[0] !== 7) {
    throw new Error(
      `[seed] invariant failed: peak spend week = [${peakWeeks.join(',')}], expected exactly [7] — weekly totals: ${JSON.stringify([...weekTotals.entries()])}`,
    );
  }

  const previousMonthSpend = [3, 4, 5, 6].reduce((sum, w) => sum + (weekTotals.get(w) ?? 0), 0);
  const thisMonthSpend = [7, 8, 9, 10].reduce((sum, w) => sum + (weekTotals.get(w) ?? 0), 0);
  const spendGrowthPct = (thisMonthSpend / previousMonthSpend - 1) * 100;
  if (Math.abs(spendGrowthPct - 18) > 1) {
    throw new Error(
      `[seed] invariant failed: spend growth vs previous month = ${spendGrowthPct.toFixed(1)}%, expected ~+18%`,
    );
  }

  // eslint-disable-next-line no-console
  console.log(
    `[seed] all invariants passed — Completed(30d)=${completedLoads30d}, ` +
      `weekly LOADING counts=${JSON.stringify([...weekLoadingCounts.entries()])}, ` +
      `completed growth (trailing4w ${trailing4wLoads} vs previous4w ${previous4wLoads})=+${completedGrowthPct.toFixed(1)}%, ` +
      `peak spend week=W7 (${maxSpend}c), spend growth=+${spendGrowthPct.toFixed(1)}%, ` +
      `active within 7 days=${activeWithinTrailing7Days}`,
  );
}
