// Hard invariants for the order-list tab counters and dashboard KPIs that are
// directly countable from the seeded data. Throws on mismatch so a bad edit
// to the generators — or a stale date anchor — fails the seed loudly instead
// of shipping wrong numbers.
import type { Prisma } from '@prisma/client';
import {
  buildBucketWindows,
  buildMonthComparisonWindows,
  type BucketWindow,
} from '../../src/dashboard/activity-bucket.util';
import { DAY_MS, SEED_NOW } from './constants';

const ACTIVE_STATUSES = ['READY', 'IN_PROGRESS', 'CONSOLIDATED', 'IN_TRANSIT', 'DECONSOLIDATED'] as const;

function assertEqual(label: string, actual: number, expected: number) {
  if (actual !== expected) {
    throw new Error(`[seed] invariant failed: ${label} = ${actual}, expected ${expected}`);
  }
}

function assertAtLeast(label: string, actual: number, minimum: number) {
  if (actual < minimum) {
    throw new Error(`[seed] invariant failed: ${label} = ${actual}, expected >= ${minimum}`);
  }
}

function within(date: Date, window: BucketWindow): boolean {
  return date >= window.start && date < window.end;
}

function countWithin(dates: Date[], window: BucketWindow): number {
  return dates.filter((date) => within(date, window)).length;
}

function sumWithin(payments: { amountCents: number; paidAt: Date }[], window: BucketWindow): number {
  return payments.reduce((sum, payment) => (within(payment.paidAt, window) ? sum + payment.amountCents : sum), 0);
}

// Every attachment has to be a self-contained image: the demo has no upload
// endpoint and no object storage, so a URL pointing anywhere else renders as a
// broken thumbnail. The size cap keeps the inline SVGs from bloating the row.
const MAX_PHOTO_URL_LENGTH = 1500;

async function assertPhotosAndComments(tx: Prisma.TransactionClient) {
  const attachments = await tx.attachment.findMany({
    select: { url: true, label: true, orderId: true, operationId: true },
  });
  assertAtLeast('Attachment rows', attachments.length, 20);
  for (const attachment of attachments) {
    if (!attachment.url.startsWith('data:image/svg+xml')) {
      throw new Error(
        `[seed] invariant failed: attachment "${attachment.label}" is not a data-URI`,
      );
    }
    if (attachment.url.length > MAX_PHOTO_URL_LENGTH) {
      throw new Error(
        `[seed] invariant failed: attachment "${attachment.label}" url is ${attachment.url.length} ` +
          `chars, expected <= ${MAX_PHOTO_URL_LENGTH}`,
      );
    }
    if (Boolean(attachment.orderId) === Boolean(attachment.operationId)) {
      throw new Error(
        `[seed] invariant failed: attachment "${attachment.label}" must hang off exactly one of ` +
          'orderId (Warehouse-note strip, "📷 n/5") or operationId (operations table)',
      );
    }
  }

  assertAtLeast('Comment rows', await tx.comment.count(), 8);

  // The operations table prints `photoCount` verbatim, so it must equal the
  // number of attachments that really exist for that operation.
  const operations = await tx.operation.findMany({
    select: { id: true, kind: true, photoCount: true, order: { select: { number: true } } },
  });
  for (const operation of operations) {
    const real = await tx.attachment.count({ where: { operationId: operation.id } });
    if (real !== operation.photoCount) {
      throw new Error(
        `[seed] invariant failed: ${operation.order.number} ${operation.kind} photoCount = ` +
          `${operation.photoCount} but has ${real} attachments`,
      );
    }
  }

  // Spec §4 / the mockup pin FR001383's per-operation photo counters exactly.
  const expectedFr001383Photos: Record<string, number> = {
    UNLOADING: 4,
    DISPOSAL: 2,
    RESTACK: 1,
    LOADING: 0,
  };
  for (const operation of operations.filter((o) => o.order.number === 'FR001383')) {
    assertEqual(
      `FR001383 ${operation.kind} photoCount`,
      operation.photoCount,
      expectedFr001383Photos[operation.kind] ?? -1,
    );
  }

  // 5 order-level photos is what makes the Warehouse-note strip render the
  // mockup's "📷 📷 +3" and the icon bar "📷 5/5".
  assertEqual(
    'FR001383 order-level photos',
    await tx.attachment.count({ where: { order: { number: 'FR001383' } } }),
    5,
  );

  // FR001674 carries MISSING_PHOTO — the alert only means something while the
  // order really has no photos.
  assertEqual(
    'FR001674 photos (MISSING_PHOTO alert)',
    await tx.attachment.count({ where: { order: { number: 'FR001674' } } }),
    0,
  );
}

async function assertOrderDetailCoverage(tx: Prisma.TransactionClient) {
  const supplies = await tx.supply.findMany({
    select: {
      sku: true,
      qty: true,
      unitPriceCents: true,
      lineTotalCents: true,
      order: { select: { number: true } },
    },
  });
  assertAtLeast('Supply rows', supplies.length, 8);
  for (const supply of supplies) {
    const expected = supply.qty * supply.unitPriceCents;
    if (supply.lineTotalCents !== expected) {
      throw new Error(
        `[seed] invariant failed: ${supply.order.number} supply "${supply.sku}" lineTotalCents = ` +
          `${supply.lineTotalCents}, expected qty * unitPrice = ${expected}`,
      );
    }
  }
  const ordersWithSupplies = new Set(supplies.map((s) => s.order.number));
  assertAtLeast('orders carrying supplies', ordersWithSupplies.size, 4);

  // "Complete" means the order tells a warehouse story rather than a bare
  // LOADING row generated for the activity chart: a real receiving flow plus a
  // warehouse note. FR001383 was the only such order before this pass.
  const withFullFlow = await tx.order.count({
    where: {
      warehouseNote: { not: null },
      dock: { not: null },
      operations: { some: { kind: 'UNLOADING' } },
      AND: [{ operations: { some: { kind: 'RESTACK' } } }],
    },
  });
  assertAtLeast('orders with a full receiving flow (unload + restack + note)', withFullFlow, 4);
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

  // Nothing may be dated after the instant the seed ran. A future row is invisible to
  // every upper-bounded window — the ten week buckets, "Completed (30d)", the "this week"
  // check below — so it does not fail loudly, it just makes a number quietly wrong.
  // See TODAY_SHIFT_MS in constants.ts for the fixture that broke this way.
  const futureOrders = await tx.order.count({ where: { scheduledAt: { gt: SEED_NOW } } });
  const futureOperations = await tx.operation.count({ where: { appliedAt: { gt: SEED_NOW } } });
  const futurePayments = await tx.payment.count({ where: { paidAt: { gt: SEED_NOW } } });
  assertEqual('orders scheduled in the future', futureOrders, 0);
  assertEqual('operations applied in the future', futureOperations, 0);
  assertEqual('payments made in the future', futurePayments, 0);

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

  // Activity chart: every CW bucket must have at least one LOADING operation (no empty
  // bars), and the trailing-4-weeks vs previous-4-weeks counts are the growth delta shown
  // beside it. Both are measured through the dashboard's own window builders — the same
  // calls DashboardService.getActivity makes — so a green seed means these numbers are the
  // numbers on the screen. Why the seed must not keep a week grid of its own: constants.ts.
  const cwWindows = buildBucketWindows('CW', SEED_NOW);
  const { recent, previous } = buildMonthComparisonWindows(SEED_NOW);

  const loadingDates = (
    await tx.operation.findMany({ where: { kind: 'LOADING' }, select: { appliedAt: true } })
  ).map((op) => op.appliedAt);

  const weekLoadingCounts = cwWindows.map((window) => countWithin(loadingDates, window));
  weekLoadingCounts.forEach((count, index) => {
    if (count < 1) {
      throw new Error(
        `[seed] invariant failed: CW bucket W${index + 1} has ${count} LOADING operations, expected >=1`,
      );
    }
  });

  // Both comparison windows are 28 days ending on the same midnight the buckets do, so
  // they are exactly W7..W10 against W3..W6 — history.ts sets those per-week targets and
  // explains why 24 against 20 is the honest figure rather than the spec's +18%.
  const trailing4wLoads = countWithin(loadingDates, recent);
  const previous4wLoads = countWithin(loadingDates, previous);
  assertEqual('trailing-4-weeks LOADING count', trailing4wLoads, 24);
  assertEqual('previous-4-weeks LOADING count', previous4wLoads, 20);
  const completedGrowthPct = (trailing4wLoads / previous4wLoads - 1) * 100;

  // Spend trend: W7 is the single peak week, and the trailing 4 weeks are ~+18% over the
  // 4 before — see generated-orders.ts for the per-order amount design.
  const payments = await tx.payment.findMany({ select: { amountCents: true, paidAt: true } });
  const weekSpend = cwWindows.map((window) => sumWithin(payments, window));

  const maxSpend = Math.max(...weekSpend);
  const peakWeeks = weekSpend.flatMap((spend, index) => (spend === maxSpend ? [index + 1] : []));
  if (peakWeeks.length !== 1 || peakWeeks[0] !== 7) {
    throw new Error(
      `[seed] invariant failed: peak spend week = [${peakWeeks.join(',')}], expected exactly [7] — weekly totals: ${JSON.stringify(weekSpend)}`,
    );
  }

  const spendGrowthPct = (sumWithin(payments, recent) / sumWithin(payments, previous) - 1) * 100;
  if (Math.abs(spendGrowthPct - 18) > 1) {
    throw new Error(
      `[seed] invariant failed: spend growth vs previous month = ${spendGrowthPct.toFixed(1)}%, expected ~+18%`,
    );
  }

  await assertPhotosAndComments(tx);
  await assertOrderDetailCoverage(tx);

  // eslint-disable-next-line no-console
  console.log(
    `[seed] all invariants passed — Completed(30d)=${completedLoads30d}, ` +
      `weekly LOADING counts=${JSON.stringify(weekLoadingCounts)}, ` +
      `completed growth (trailing4w ${trailing4wLoads} vs previous4w ${previous4wLoads})=+${completedGrowthPct.toFixed(1)}%, ` +
      `peak spend week=W7 (${maxSpend}c), spend growth=+${spendGrowthPct.toFixed(1)}%, ` +
      `active within 7 days=${activeWithinTrailing7Days}, ` +
      `attachments=${await tx.attachment.count()}, comments=${await tx.comment.count()}, ` +
      `supplies=${await tx.supply.count()}, operations=${await tx.operation.count()}`,
  );
}
