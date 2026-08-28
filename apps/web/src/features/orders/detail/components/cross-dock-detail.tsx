import type { OrderDetailDto } from '@freitty/contracts';
import { OrderDetailChrome } from './shared/order-detail-chrome';
import { OperationsTable } from './shared/operations-table';
import { SuppliesTable } from './shared/supplies-table';
import { DockSchematic } from './cross-dock/dock-schematic';
import { ExpectedActualCards } from './cross-dock/expected-actual-cards';

interface CrossDockDetailProps {
  order: OrderDetailDto;
}

/** 1:1 with refs/Freitty_For_Candidate.html §03 Cross-Dock — Detail. */
export function CrossDockDetail({ order }: CrossDockDetailProps) {
  return (
    <OrderDetailChrome order={order}>
      <div className="mb-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-[300px_1fr]">
        <DockSchematic order={order} />
        <ExpectedActualCards order={order} />
      </div>
      <OperationsTable orderNumber={order.number} operations={order.operations} />
      <SuppliesTable
        orderNumber={order.number}
        supplies={order.supplies}
        subtotalCents={order.supplySubtotalCents}
      />
    </OrderDetailChrome>
  );
}
