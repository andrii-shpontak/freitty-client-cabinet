import type { OrderDetailDto } from '@freitty/contracts';
import { Card } from '../../../../../components/ui/card';
import { PhotoStrip } from '../shared/photo-strip';

interface ExpectedActualCardsProps {
  order: OrderDetailDto;
}

export function ExpectedActualCards({ order }: ExpectedActualCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <Card className="p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-fc-muted">Expected (BOL)</div>
        <div className="text-[28px] font-bold text-fc-sidebar">{order.expected.qty}</div>
        <div className="text-[11px] text-fc-muted">{order.expected.unitLabel}</div>
      </Card>

      <div className="relative rounded-[10px] border border-[#FDE68A] bg-[#FEF3C7] p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-[#78350F]">Actual (warehouse)</div>
        {order.actual ? (
          <>
            <div className="flex items-baseline gap-1.5 text-[28px] font-bold text-[#78350F]">
              {order.actual.qty}
              {order.actual.delta !== 0 && (
                <span className="rounded-full bg-[#FB923C] px-2 py-0.5 text-xs text-white">
                  {order.actual.delta > 0 ? '+' : ''}
                  {order.actual.delta}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#78350F]">Delta from BOL · read-only</div>
          </>
        ) : (
          <div className="text-[13px] text-[#78350F]">Not counted yet</div>
        )}
      </div>

      <Card className="p-3">
        <div className="mb-1.5 text-[10px] font-bold uppercase text-fc-muted">Warehouse note</div>
        {order.warehouseNote ? (
          <div className="text-[12px] leading-relaxed text-fc-ink">&ldquo;{order.warehouseNote}&rdquo;</div>
        ) : (
          <div className="text-[12px] text-fc-muted">No warehouse note yet.</div>
        )}
        <PhotoStrip photos={order.photos} />
      </Card>
    </div>
  );
}
