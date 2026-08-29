import { OrderFlag, type OrderDetailDto } from '@freitty/contracts';
import { Badge } from '../../../../../components/ui/badge';

interface SubOrderTreeProps {
  order: OrderDetailDto;
}

function flagLabel(flag: OrderFlag): string {
  switch (flag) {
    case OrderFlag.MISSING_PHOTO:
      return '⚠ Missing photo';
    case OrderFlag.QTY_DELTA:
      return '⚠ Qty delta';
    case OrderFlag.AWAITING_ACTION:
      return '⚠ Awaiting action';
  }
}

/** Consolidation's own layout element (top-level-plan.md decision 5) — no mockup screen for it. */
export function SubOrderTree({ order }: SubOrderTreeProps) {
  return (
    <div className="mb-3.5 overflow-hidden rounded-[10px] border border-fc-border bg-white">
      <div className="border-b border-fc-border px-3.5 py-3 font-bold text-fc-sidebar">
        Sub-orders ({order.subOrders.length})
      </div>
      <ul>
        {order.subOrders.map((sub, index) => {
          const flagged = sub.flags.length > 0;
          return (
            <li
              key={sub.code}
              className={`flex flex-wrap items-center gap-3 px-3.5 py-3 text-[13px] ${
                index > 0 ? 'border-t border-fc-border' : ''
              } ${flagged ? 'bg-[#FEF2F2]' : ''}`}
            >
              <span className="w-4 text-fc-muted" aria-hidden>
                └
              </span>
              <strong className="text-fc-blue-dark">{sub.code}</strong>
              <span className="text-fc-muted">Ref N: {sub.refN}</span>
              <span className="font-semibold">{sub.palletQty} pallets</span>
              {flagged && (
                <span className="ml-auto flex flex-wrap gap-1.5">
                  {sub.flags.map((flag) => (
                    <Badge key={flag} variant="alert">
                      {flagLabel(flag)}
                    </Badge>
                  ))}
                </span>
              )}
            </li>
          );
        })}
        {order.subOrders.length === 0 && (
          <li className="px-3.5 py-6 text-center text-[13px] text-fc-muted">No sub-orders yet.</li>
        )}
      </ul>
    </div>
  );
}
