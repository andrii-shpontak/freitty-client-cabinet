import { OrderFlag, OrderStatus, UserRole, type OrderDetailDto } from '@freitty/contracts';
import { Badge, type BadgeVariant } from '../../../../../components/ui/badge';
import { typeBadge } from '../../../../../lib/order-display';

interface OrderHeaderProps {
  order: OrderDetailDto;
}

// "On Stock" / "In Transit" isn't a modeled field (domain-and-api-spec.md §5 has no
// such flag) — derived from status: goods are physically at the hub for every status
// except IN_TRANSIT, which gets its own badge.
function stockBadge(order: OrderDetailDto): { variant: BadgeVariant; label: string } {
  return order.status === OrderStatus.IN_TRANSIT
    ? { variant: 'prog', label: '● In Transit' }
    : { variant: 'new', label: '● On Stock' };
}

export function OrderHeader({ order }: OrderHeaderProps) {
  const type = typeBadge(order.type);
  const stock = stockBadge(order);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2.5">
      <span className="text-lg text-fc-blue" aria-hidden>
        📦
      </span>
      <span className="text-[13px] text-fc-muted">Order#:</span>
      <strong className="min-w-0 break-all text-[15px] text-fc-sidebar">{order.number}</strong>
      <Badge variant={type.variant}>{type.label}</Badge>
      <Badge variant={stock.variant}>{stock.label}</Badge>
      {order.nextAction && <Badge variant="prog">{order.nextAction}</Badge>}
      {order.refN && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-fc-border bg-white px-2.5 py-1 text-[12px]">
          <span className="text-fc-muted">Ref N:</span>
          <span className="font-semibold text-fc-blue-dark">{order.refN}</span>
        </span>
      )}
      <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-fc-border bg-fc-bg-alt py-1 pl-1 pr-2.5 text-[11.5px] font-bold text-fc-sidebar">
        <span className="font-medium text-gray-400">by</span>
        <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-fc-blue text-[9px] font-extrabold text-white">
          {order.createdBy.shortCode}
        </span>
        {order.createdBy.name}
        <span className="rounded bg-fc-badge-prog-bg px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-fc-badge-prog-text">
          {order.createdBy.role === UserRole.ADMIN ? 'ADMIN' : 'DISP'}
        </span>
      </span>
      {order.flags.includes(OrderFlag.QTY_DELTA) && (
        <Badge variant="warn">⚠ Actual ≠ Expected</Badge>
      )}
    </div>
  );
}
