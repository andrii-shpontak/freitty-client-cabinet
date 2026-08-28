import type { OrderDetailDto } from '@freitty/contracts';
import { Card } from '../../../../../components/ui/card';

interface MasterAggregatesProps {
  order: OrderDetailDto;
}

// OrderListItemDto.trailerSummary is the authoritative source; falling back to a
// count of distinct trailers from operations only when the API left it null.
function trailerSummary(order: OrderDetailDto): string {
  if (order.trailerSummary) return order.trailerSummary;
  const trailers = new Set(order.operations.map((op) => op.trailer).filter((t): t is string => Boolean(t)));
  return trailers.size > 0 ? String(trailers.size) : '—';
}

export function MasterAggregates({ order }: MasterAggregatesProps) {
  const totalPallets = order.subOrders.reduce((sum, sub) => sum + sub.palletQty, 0);

  return (
    <div className="mb-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <Card className="p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-fc-muted">Total pallets</div>
        <div className="text-[28px] font-bold text-fc-sidebar">{totalPallets}</div>
        <div className="text-[11px] text-fc-muted">across all sub-orders</div>
      </Card>
      <Card className="p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-fc-muted">Sub-orders</div>
        <div className="text-[28px] font-bold text-fc-sidebar">{order.subOrderCount}</div>
        <div className="text-[11px] text-fc-muted">consolidated into this master order</div>
      </Card>
      <Card className="p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-fc-muted">Trailers consolidated</div>
        <div className="text-[28px] font-bold text-fc-sidebar">{trailerSummary(order)}</div>
      </Card>
    </div>
  );
}
