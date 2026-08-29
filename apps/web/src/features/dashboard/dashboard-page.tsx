import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { DashboardSummaryDto, OrderListResponse } from '@freitty/contracts';
import { apiFetch } from '../../lib/api-client';
import { queryKeys } from '../../lib/query-keys';
import { useAuth } from '../auth/auth-context';
import { Spinner } from '../../components/ui/spinner';
import { ErrorState } from '../../components/ui/error-state';
import { EmptyState } from '../../components/ui/empty-state';
import { DashboardKpis } from './components/dashboard-kpis';
import { OrderSummaryCard } from './components/order-summary-card';
import { ActivityPanel } from './components/activity-panel';

// "Active Orders" reproduces the mockup's mixed-status four cards (New / In
// progress / Alert / Completed), not a strict IN_PROGRESS filter, so this
// pulls the default (unfiltered) first page at the mockup's card count.
const ACTIVE_ORDERS_QUERY = { tab: 'all', status: 'ANY', limit: 4 } as const;

export function DashboardPage() {
  const { user } = useAuth();

  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboard.summary('30d'),
    queryFn: () => apiFetch<DashboardSummaryDto>('/dashboard/summary?period=30d'),
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list(ACTIVE_ORDERS_QUERY),
    queryFn: () =>
      apiFetch<OrderListResponse>(
        `/orders?tab=${ACTIVE_ORDERS_QUERY.tab}&status=${ACTIVE_ORDERS_QUERY.status}&limit=${ACTIVE_ORDERS_QUERY.limit}`,
      ),
  });

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-fc-sidebar">Welcome, {user?.name} 👋</h1>

      {summaryQuery.isLoading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}
      {summaryQuery.isError && (
        <ErrorState title="Couldn't load your summary" onRetry={() => void summaryQuery.refetch()} />
      )}
      {summaryQuery.data && <DashboardKpis summary={summaryQuery.data} />}

      <div className="mb-3 mt-5 flex items-center justify-between">
        <h2 className="text-base font-bold text-fc-sidebar">Active Orders</h2>
        <Link to="/orders" className="text-xs font-semibold text-fc-blue no-underline">
          View all →
        </Link>
      </div>

      {ordersQuery.isLoading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}
      {ordersQuery.isError && (
        <ErrorState title="Couldn't load active orders" onRetry={() => void ordersQuery.refetch()} />
      )}
      {ordersQuery.data && ordersQuery.data.items.length === 0 && (
        <EmptyState icon="📦" title="No active orders" description="New orders will show up here." />
      )}
      {ordersQuery.data && ordersQuery.data.items.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {ordersQuery.data.items.map((order) => (
            <OrderSummaryCard key={order.number} order={order} />
          ))}
        </div>
      )}

      <ActivityPanel />
    </div>
  );
}
