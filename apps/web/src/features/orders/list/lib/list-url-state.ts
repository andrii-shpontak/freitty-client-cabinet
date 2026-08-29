import {
  dateRangeFilterSchema,
  hubFilterSchema,
  orderTabSchema,
  statusFilterSchema,
  type DateRangeFilter,
  type HubFilter,
  type OrderListQuery,
  type OrderTab,
  type PipelineQuery,
  type StatusFilter,
} from '@freitty/contracts';

export const ORDER_LIST_VIEWS = ['cards', 'table', 'pipeline'] as const;
export type OrderListView = (typeof ORDER_LIST_VIEWS)[number];

/** Every filter, the active tab/view and the page live here — the URL is the single source of truth (spec §5/§7). */
export interface OrderListFilters {
  tab: OrderTab;
  hub: HubFilter;
  dateRange: DateRangeFilter;
  status: StatusFilter;
  /** Topbar search term. Absent rather than empty so it never reaches the API as `q=`. */
  q?: string;
  page: number;
  limit: number;
  view: OrderListView;
}

const DEFAULT_FILTERS: OrderListFilters = {
  tab: 'all',
  hub: 'ALL',
  dateRange: 'ALL_TIME',
  status: 'ANY',
  page: 1,
  limit: 6,
  view: 'cards',
};

interface EnumLikeSchema {
  safeParse: (value: unknown) => { success: boolean };
}

function readEnum<T extends string>(schema: EnumLikeSchema, raw: string | null, fallback: T): T {
  return raw !== null && schema.safeParse(raw).success ? (raw as T) : fallback;
}

function readPositiveInt(raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function readSearchTerm(raw: string | null): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function readView(raw: string | null): OrderListView {
  return ORDER_LIST_VIEWS.includes(raw as OrderListView) ? (raw as OrderListView) : DEFAULT_FILTERS.view;
}

export function readOrderListFilters(searchParams: URLSearchParams): OrderListFilters {
  return {
    tab: readEnum(orderTabSchema, searchParams.get('tab'), DEFAULT_FILTERS.tab),
    hub: readEnum(hubFilterSchema, searchParams.get('hub'), DEFAULT_FILTERS.hub),
    dateRange: readEnum(dateRangeFilterSchema, searchParams.get('dateRange'), DEFAULT_FILTERS.dateRange),
    status: readEnum(statusFilterSchema, searchParams.get('status'), DEFAULT_FILTERS.status),
    q: readSearchTerm(searchParams.get('q')),
    page: readPositiveInt(searchParams.get('page'), DEFAULT_FILTERS.page),
    limit: readPositiveInt(searchParams.get('limit'), DEFAULT_FILTERS.limit),
    view: readView(searchParams.get('view')),
  };
}

export function toPipelineQuery(filters: OrderListFilters): PipelineQuery {
  return {
    tab: filters.tab,
    hub: filters.hub,
    dateRange: filters.dateRange,
    status: filters.status,
    q: filters.q,
  };
}

export function toOrderListQuery(filters: OrderListFilters): OrderListQuery {
  return { ...toPipelineQuery(filters), page: filters.page, limit: filters.limit };
}

/** The filter half of the query string, shared by the list, the CSV export and the board. */
export function toPipelineQueryString(query: PipelineQuery): string {
  const params = new URLSearchParams({
    tab: query.tab,
    hub: query.hub,
    dateRange: query.dateRange,
    status: query.status,
  });
  if (query.q) {
    params.set('q', query.q);
  }
  return params.toString();
}

export function toQueryString(query: OrderListQuery): string {
  const params = new URLSearchParams(toPipelineQueryString(query));
  params.set('page', String(query.page));
  params.set('limit', String(query.limit));
  return params.toString();
}

/** Serialises the full filter set (including `view`, which is UI-only and never sent to the API). */
export function filtersToSearchParams(filters: OrderListFilters): URLSearchParams {
  const params = new URLSearchParams(toQueryString(toOrderListQuery(filters)));
  params.set('view', filters.view);
  return params;
}
