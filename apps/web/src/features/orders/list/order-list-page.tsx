import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  hubFilterSchema,
  type DateRangeFilter,
  type HubDto,
  type HubFilter,
  type OrderListResponse,
  type OrderTab,
  type StatusFilter,
} from '@freitty/contracts';
import { apiFetch } from '../../../lib/api-client';
import { queryKeys } from '../../../lib/query-keys';
import { Button } from '../../../components/ui/button';
import { Chip } from '../../../components/ui/chip';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { Tabs, type TabItem } from '../../../components/ui/tabs';
import { FilterGroup } from './components/filter-group';
import { OrderCard } from './components/order-card';
import { OrderPipeline } from './components/order-pipeline';
import { OrderTable } from './components/order-table';
import { ViewSwitcher } from './components/view-switcher';
import { exportOrdersCsv } from './lib/export-orders-csv';
import {
  filtersToSearchParams,
  readOrderListFilters,
  toOrderListQuery,
  toPipelineQuery,
  toQueryString,
  type OrderListFilters,
} from './lib/list-url-state';

const DATE_RANGE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: 'ALL_TIME', label: 'All time' },
  { value: 'LAST_30_DAYS', label: 'Last 30 days' },
  { value: 'TODAY', label: 'Today' },
  { value: 'THIS_WEEK', label: 'This week' },
];

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ANY', label: 'Any' },
  { value: 'NEW', label: 'New' },
  { value: 'IN_PROGRESS', label: 'In progress' },
];

export function OrderListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readOrderListFilters(searchParams);

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Any real filter change starts back at page 1; only Prev/Next move `page` on its own.
  function applyFilterChange(patch: Partial<Omit<OrderListFilters, 'page'>>) {
    setSearchParams(filtersToSearchParams({ ...filters, ...patch, page: 1 }));
  }

  function goToPage(page: number) {
    setSearchParams(filtersToSearchParams({ ...filters, page }));
  }

  const apiQuery = toOrderListQuery(filters);

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list(apiQuery),
    queryFn: () => apiFetch<OrderListResponse>(`/orders?${toQueryString(apiQuery)}`),
    placeholderData: keepPreviousData,
  });

  const hubsQuery = useQuery({
    queryKey: queryKeys.hubs.all(),
    queryFn: () => apiFetch<HubDto[]>('/hubs'),
    staleTime: 5 * 60_000,
  });

  async function handleExport() {
    setExportError(null);
    setIsExporting(true);
    try {
      await exportOrdersCsv(filters);
    } catch {
      setExportError('Could not export orders. Please try again.');
    } finally {
      setIsExporting(false);
    }
  }

  const tabCounts = ordersQuery.data?.tabCounts;
  const tabs: TabItem[] = [
    { key: 'all', label: 'All', count: tabCounts?.all },
    { key: 'crossDock', label: 'Cross-Dock', count: tabCounts?.crossDock },
    { key: 'consolidation', label: 'Consolidation', count: tabCounts?.consolidation },
    { key: 'alerts', label: 'Alerts', count: tabCounts?.alerts, countVariant: 'alert' },
    { key: 'drafts', label: 'Drafts', count: tabCounts?.drafts },
  ];

  // The list query stays enabled on the board too — the tab counts come from it.
  const isPipeline = filters.view === 'pipeline';
  const items = ordersQuery.data?.items ?? [];
  const total = ordersQuery.data?.total ?? 0;
  const hasNextPage = filters.page * filters.limit < total;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-fc-sidebar">All Orders</h1>
        <div className="ml-auto flex flex-col items-end gap-1">
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => void handleExport()} disabled={isExporting}>
              📥 {isExporting ? 'Exporting…' : 'Export CSV'}
            </Button>
            <Button onClick={() => navigate('/orders/new')}>+ New Order</Button>
          </div>
          {exportError && <span className="text-[11px] text-fc-red">{exportError}</span>}
        </div>
      </div>

      <Tabs items={tabs} activeKey={filters.tab} onChange={(key) => applyFilterChange({ tab: key as OrderTab })} />

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <FilterGroup label="Hub">
          <Chip active={filters.hub === 'ALL'} onClick={() => applyFilterChange({ hub: 'ALL' })}>
            All
          </Chip>
          {hubsQuery.data
            ?.filter((hub) => hubFilterSchema.safeParse(hub.code).success)
            .map((hub) => (
              <Chip
                key={hub.code}
                active={filters.hub === hub.code}
                onClick={() => applyFilterChange({ hub: hub.code as HubFilter })}
              >
                {hub.name}
              </Chip>
            ))}
        </FilterGroup>

        <FilterGroup label="Date">
          {DATE_RANGE_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              active={filters.dateRange === option.value}
              onClick={() => applyFilterChange({ dateRange: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </FilterGroup>

        <FilterGroup label="Status">
          {STATUS_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              active={filters.status === option.value}
              onClick={() => applyFilterChange({ status: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </FilterGroup>

        {filters.q && (
          <FilterGroup label="Search">
            <Chip active onClick={() => applyFilterChange({ q: undefined })} title="Clear search">
              “{filters.q}” ✕
            </Chip>
          </FilterGroup>
        )}

        <div className="ml-auto">
          <ViewSwitcher view={filters.view} onChange={(view) => applyFilterChange({ view })} />
        </div>
      </div>

      {isPipeline && (
        <div className="mb-4 rounded-md border border-[#DDD6FE] border-l-[3px] border-l-[#5B21B6] bg-[#F5F3FF] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#4C1D95]">
          <strong>⎔ Pipeline</strong> — drag a card one column to the right to advance it, or use the ↦ button on
          the card to do the same from the keyboard. The tab, hub, date, status and search filters above narrow the
          board exactly as they narrow the list; each column shows its first cards and its full filtered count.
        </div>
      )}

      {isPipeline ? (
        <OrderPipeline query={toPipelineQuery(filters)} />
      ) : ordersQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : ordersQuery.isError ? (
        <ErrorState
          message="Could not load orders."
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="📦"
          title="No orders match these filters"
          description={
            filters.q
              ? `Nothing matches “${filters.q}”. Clear the search or widen the tab, hub, date range or status filter.`
              : 'Try widening the tab, hub, date range or status filter.'
          }
        />
      ) : filters.view === 'table' ? (
        <OrderTable orders={items} />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {items.map((order) => (
            <OrderCard key={order.number} order={order} />
          ))}
        </div>
      )}

      {!isPipeline && items.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-fc-muted">
          <div>
            Showing {items.length} of {total}
          </div>
          <div className="flex gap-1">
            <Button
              variant="secondary"
              className="px-2.5 py-1"
              disabled={filters.page <= 1}
              onClick={() => goToPage(filters.page - 1)}
            >
              ← Prev
            </Button>
            <Button variant="secondary" className="px-2.5 py-1" disabled={!hasNextPage} onClick={() => goToPage(filters.page + 1)}>
              Next →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
