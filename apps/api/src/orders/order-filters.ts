import type { Prisma } from '@prisma/client';
import {
  OrderFlag,
  OrderStatus,
  OrderType,
  type OrderListQuery,
  type OrderTab,
  type PipelineQuery,
  type TabCounts,
} from '@freitty/contracts';
import type { PrismaService } from '../prisma/prisma.service';

const IN_FLIGHT_STATUSES = [
  OrderStatus.IN_PROGRESS,
  OrderStatus.CONSOLIDATED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DECONSOLIDATED,
] as const;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

// Monday-start ISO week, computed in UTC to keep boundaries deterministic in tests.
function startOfIsoWeekUtc(date: Date): Date {
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() + diffToMonday);
  return startOfUtcDay(monday);
}

function dateRangeWhere(dateRange: OrderListQuery['dateRange'], now: Date): Prisma.OrderWhereInput | undefined {
  if (dateRange === 'ALL_TIME') {
    return undefined;
  }
  if (dateRange === 'TODAY') {
    const start = startOfUtcDay(now);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { scheduledAt: { gte: start, lt: end } };
  }
  if (dateRange === 'THIS_WEEK') {
    const start = startOfIsoWeekUtc(now);
    const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    return { scheduledAt: { gte: start, lt: end } };
  }
  // LAST_30_DAYS: no upper bound, so upcoming scheduled shipments still show in the default view.
  const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { scheduledAt: { gte: start } };
}

function statusWhere(status: OrderListQuery['status']): Prisma.OrderWhereInput | undefined {
  if (status === 'NEW') return { status: OrderStatus.READY };
  if (status === 'IN_PROGRESS') return { status: { in: [...IN_FLIGHT_STATUSES] } };
  return undefined;
}

function hubWhere(hub: OrderListQuery['hub']): Prisma.OrderWhereInput | undefined {
  if (hub === 'ALL') return undefined;
  return { hub: { code: hub } };
}

function searchWhere(q: string | undefined): Prisma.OrderWhereInput | undefined {
  if (!q) return undefined;
  return {
    OR: [
      { number: { contains: q, mode: 'insensitive' } },
      { refN: { contains: q, mode: 'insensitive' } },
      { subOrders: { some: { refN: { contains: q, mode: 'insensitive' } } } },
    ],
  };
}

/**
 * Filters shared by every tab bucket: hub, dateRange, status, q, company scope — never the tab itself.
 * Typed on `PipelineQuery` because the kanban board applies the same predicate without page/limit.
 */
export function buildCommonWhere(query: PipelineQuery, companyId: string, now = new Date()): Prisma.OrderWhereInput {
  const parts = [hubWhere(query.hub), dateRangeWhere(query.dateRange, now), statusWhere(query.status), searchWhere(query.q)].filter(
    (part): part is Prisma.OrderWhereInput => part !== undefined,
  );
  return { companyId, AND: parts };
}

// Precedence (confirmed against seed: drafts 1, alerts 2, crossDock 18, consolidation 6, sum 27):
// draft status wins over everything; among the rest, an alert-flagged order (MISSING_PHOTO)
// is reported under "alerts" and excluded from its type bucket, so the four buckets partition
// every order exactly once and `all` needs no predicate of its own.
export function tabWhere(tab: OrderTab): Prisma.OrderWhereInput | undefined {
  switch (tab) {
    case 'drafts':
      return { status: OrderStatus.DRAFT };
    case 'alerts':
      return { status: { not: OrderStatus.DRAFT }, flags: { has: OrderFlag.MISSING_PHOTO } };
    case 'crossDock':
      return { status: { not: OrderStatus.DRAFT }, NOT: { flags: { has: OrderFlag.MISSING_PHOTO } }, type: OrderType.CROSS_DOCK };
    case 'consolidation':
      return { status: { not: OrderStatus.DRAFT }, NOT: { flags: { has: OrderFlag.MISSING_PHOTO } }, type: OrderType.CONSOLIDATION };
    case 'all':
    default:
      return undefined;
  }
}

export function buildListWhere(commonWhere: Prisma.OrderWhereInput, tab: OrderTab): Prisma.OrderWhereInput {
  const tabPredicate = tabWhere(tab);
  return tabPredicate ? { AND: [commonWhere, tabPredicate] } : commonWhere;
}

/** All 5 counts as DB-side COUNT queries against the same `commonWhere`, never by loading rows. */
export async function computeTabCounts(prisma: PrismaService, commonWhere: Prisma.OrderWhereInput): Promise<TabCounts> {
  const [all, crossDock, consolidation, alerts, drafts] = await Promise.all([
    prisma.order.count({ where: commonWhere }),
    prisma.order.count({ where: buildListWhere(commonWhere, 'crossDock') }),
    prisma.order.count({ where: buildListWhere(commonWhere, 'consolidation') }),
    prisma.order.count({ where: buildListWhere(commonWhere, 'alerts') }),
    prisma.order.count({ where: buildListWhere(commonWhere, 'drafts') }),
  ]);
  return { all, crossDock, consolidation, alerts, drafts };
}
