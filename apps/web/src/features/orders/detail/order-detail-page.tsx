import { Link, useParams } from 'react-router-dom';
import { OrderType } from '@freitty/contracts';
import { Spinner } from '../../../components/ui/spinner';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { ApiError } from '../../../lib/api-client';
import { useOrderDetail } from './hooks/use-order-detail';
import { CrossDockDetail } from './components/cross-dock-detail';
import { ConsolidationDetail } from './components/consolidation-detail';

/**
 * Fetches GET /orders/:number and branches on `type` into two genuinely separate
 * layouts (top-level-plan.md decision 5) — never a single conditional mega-component.
 */
export function OrderDetailPage() {
  const { number = '' } = useParams<{ number: string }>();
  const { data, isLoading, isError, error, refetch } = useOrderDetail(number);

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <EmptyState
          icon="📦"
          title="Order not found"
          description={`No order matches "${number}".`}
          action={
            <Link to="/orders" className="text-[13px] font-semibold text-fc-blue">
              ← Back to orders
            </Link>
          }
        />
      );
    }
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load this order.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data) return null;

  return data.type === OrderType.CONSOLIDATION ? <ConsolidationDetail order={data} /> : <CrossDockDetail order={data} />;
}
