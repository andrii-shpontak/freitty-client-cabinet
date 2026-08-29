import { Injectable } from '@nestjs/common';
import {
  OperationKind,
  OrderFlag,
  OrderStatus,
  type ActivityGranularity,
  type DashboardActivityDto,
  type DashboardSummaryDto,
} from '@freitty/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { buildBucketWindows, buildMonthComparisonWindows, type BucketWindow } from './activity-bucket.util';

// In-flight order statuses — everything between intake (DRAFT) and closure (CLOSED).
const ACTIVE_STATUSES = [
  OrderStatus.READY,
  OrderStatus.IN_PROGRESS,
  OrderStatus.CONSOLIDATED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DECONSOLIDATED,
] as const;

interface BucketAggregate {
  idx: number;
  completedOrders: number;
  spendCents: number;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(companyId: string, periodDays: number): Promise<DashboardSummaryDto> {
    const referenceNow = await this.getReferenceNow(companyId);
    const weekAgo = new Date(referenceNow.getTime() - 7 * 24 * 60 * 60 * 1000);

    // "Completed" counts finished LOADING operations, not closed orders: one shipment can
    // involve several truckloads, and with 27 orders (7 of them active) a closed-order count
    // could never reach the 24 the dashboard reports.
    const [activeOrdersValue, activeThisWeek, completedLoads, priorCompletedLoads, awaitingAction, alertOrders] =
      await Promise.all([
        this.prisma.order.count({ where: { companyId, status: { in: [...ACTIVE_STATUSES] } } }),
        this.prisma.order.count({
          where: { companyId, status: { in: [...ACTIVE_STATUSES] }, scheduledAt: { gte: weekAgo } },
        }),
        this.prisma.operation.count({
          where: {
            order: { companyId },
            kind: OperationKind.LOADING,
            appliedAt: { gte: this.daysAgo(referenceNow, periodDays) },
          },
        }),
        this.prisma.operation.count({
          where: {
            order: { companyId },
            kind: OperationKind.LOADING,
            appliedAt: {
              gte: this.daysAgo(referenceNow, periodDays * 2),
              lt: this.daysAgo(referenceNow, periodDays),
            },
          },
        }),
        this.prisma.order.count({
          where: { companyId, status: { in: [...ACTIVE_STATUSES] }, flags: { has: OrderFlag.AWAITING_ACTION } },
        }),
        this.prisma.order.findMany({
          where: { companyId, status: { in: [...ACTIVE_STATUSES] }, flags: { has: OrderFlag.MISSING_PHOTO } },
          select: { number: true },
        }),
      ]);

    const completedDelta = completedLoads - priorCompletedLoads;

    return {
      activeOrders: {
        value: activeOrdersValue,
        deltaLabel: `${activeThisWeek} this week`,
        direction: activeThisWeek > 0 ? 'up' : 'flat',
      },
      completed: {
        value: completedLoads,
        deltaLabel:
          completedDelta === 0
            ? 'same as last month'
            : `${Math.abs(completedDelta)} ${completedDelta > 0 ? 'more' : 'fewer'} than last month`,
        direction: completedDelta === 0 ? 'flat' : completedDelta > 0 ? 'up' : 'down',
      },
      needAttention: {
        value: awaitingAction + alertOrders.length,
        awaitingAction,
        alerts: alertOrders.map((order) => ({ orderNumber: order.number, reason: 'photo missing' })),
      },
    };
  }

  async getActivity(companyId: string, granularity: ActivityGranularity): Promise<DashboardActivityDto> {
    const referenceNow = await this.getReferenceNow(companyId);
    const windows = buildBucketWindows(granularity, referenceNow);
    const bucketAggregates = await this.aggregateWindows(companyId, windows);

    const buckets = windows.map((window, i) => ({
      label: window.label,
      completedOrders: bucketAggregates[i]?.completedOrders ?? 0,
      spendCents: bucketAggregates[i]?.spendCents ?? 0,
    }));

    const completedTotal = buckets.reduce((sum, b) => sum + b.completedOrders, 0);
    const spendTotalCents = buckets.reduce((sum, b) => sum + b.spendCents, 0);
    const avgPerOrderCents = completedTotal > 0 ? Math.round(spendTotalCents / completedTotal) : 0;

    const bestBucket = buckets.reduce(
      (best, b) => (b.spendCents > best.spendCents ? b : best),
      buckets[0] ?? { label: '', completedOrders: 0, spendCents: 0 },
    );

    // Growth in completed loads over the trailing 4 weeks vs the 4 weeks before, independent of
    // the chart's granularity — the same measure the bars plot and the KPI card reports, so the
    // page never shows two different "completed" figures.
    const { recent, previous } = buildMonthComparisonWindows(referenceNow);
    const [recentAggregate, previousAggregate] = await this.aggregateWindows(companyId, [recent, previous]);
    const recentCompleted = recentAggregate?.completedOrders ?? 0;
    const previousCompleted = previousAggregate?.completedOrders ?? 0;
    const completedDeltaPct =
      previousCompleted > 0
        ? Math.round(((recentCompleted - previousCompleted) / previousCompleted) * 100)
        : recentCompleted > 0
          ? 100
          : 0;

    return {
      granularity,
      buckets,
      summary: {
        completedTotal,
        completedDeltaPct,
        spendTotalCents,
        avgPerOrderCents,
        bestBucketLabel: bestBucket.label,
        bestBucketSpendCents: bestBucket.spendCents,
      },
    };
  }

  // One clock for the whole app: the orders list filters on wall-clock time and the seed
  // anchors its history to now(), so the dashboard must not run on a separate calendar.
  private async getReferenceNow(_companyId: string): Promise<Date> {
    return new Date();
  }

  private daysAgo(from: Date, days: number): Date {
    return new Date(from.getTime() - days * 24 * 60 * 60 * 1000);
  }

  /**
   * Per-bucket aggregate, computed entirely in SQL. The two measures come from different
   * tables — completed loads from Operation, spend from Payment — so they are correlated
   * subqueries rather than two joins, which would multiply rows against each other.
   */
  private async aggregateWindows(companyId: string, windows: BucketWindow[]): Promise<BucketAggregate[]> {
    if (windows.length === 0) return [];
    const starts = windows.map((w) => w.start);
    const ends = windows.map((w) => w.end);

    const rows = await this.prisma.$queryRaw<{ idx: number; completed_orders: number; spend_cents: bigint }[]>`
      SELECT s.idx::int AS idx,
             (SELECT COUNT(*) FROM "Operation" op
                JOIN "Order" o ON o.id = op."orderId"
               WHERE op.kind = 'LOADING'
                 AND o."companyId" = ${companyId}
                 AND op."appliedAt" >= s.bucket_start
                 AND op."appliedAt" < s.bucket_end)::int AS completed_orders,
             (SELECT COALESCE(SUM(p."amountCents"), 0) FROM "Payment" p
               WHERE p."companyId" = ${companyId}
                 AND p."orderId" IS NOT NULL
                 AND p."paidAt" >= s.bucket_start
                 AND p."paidAt" < s.bucket_end)::bigint AS spend_cents
      FROM unnest(${starts}::timestamptz[], ${ends}::timestamptz[]) WITH ORDINALITY AS s(bucket_start, bucket_end, idx)
      ORDER BY s.idx
    `;

    return windows.map((_, i) => {
      const row = rows.find((r) => r.idx === i + 1);
      return {
        idx: i + 1,
        completedOrders: row ? Number(row.completed_orders) : 0,
        spendCents: row ? Number(row.spend_cents) : 0,
      };
    });
  }
}
