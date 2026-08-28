import type { OrderDetailDto } from '@freitty/contracts';
import { OrderDetailChrome } from './shared/order-detail-chrome';
import { OperationsTable } from './shared/operations-table';
import { SuppliesTable } from './shared/supplies-table';
import { MasterAggregates } from './consolidation/master-aggregates';
import { SubOrderTree } from './consolidation/sub-order-tree';

interface ConsolidationDetailProps {
  order: OrderDetailDto;
}

/**
 * No mockup screen covers this (top-level-plan.md decision 5) — own layout built
 * from the shared chrome plus a sub-order tree and master-order aggregates.
 * Operations/Supplies only render when the order actually has any.
 */
export function ConsolidationDetail({ order }: ConsolidationDetailProps) {
  return (
    <OrderDetailChrome order={order}>
      <MasterAggregates order={order} />
      <SubOrderTree order={order} />
      {order.operations.length > 0 && <OperationsTable operations={order.operations} />}
      {order.supplies.length > 0 && (
        <SuppliesTable supplies={order.supplies} subtotalCents={order.supplySubtotalCents} />
      )}
    </OrderDetailChrome>
  );
}
