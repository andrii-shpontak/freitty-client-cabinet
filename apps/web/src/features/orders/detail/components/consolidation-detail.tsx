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
 */
export function ConsolidationDetail({ order }: ConsolidationDetailProps) {
  return (
    <OrderDetailChrome order={order}>
      <MasterAggregates order={order} />
      <SubOrderTree order={order} />
      <OperationsTable orderNumber={order.number} operations={order.operations} />
      <SuppliesTable
        orderNumber={order.number}
        supplies={order.supplies}
        subtotalCents={order.supplySubtotalCents}
      />
    </OrderDetailChrome>
  );
}
