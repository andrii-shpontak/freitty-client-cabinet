import type { DragEvent, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import type { OrderListItemDto } from '@freitty/contracts';
import { Badge } from '../../../../components/ui/badge';
import { Card } from '../../../../components/ui/card';
import { statusBadge, typeBadge, formatDate } from '../../../../lib/order-display';
import { QtyCell } from './qty-cell';

export interface OrderCardCompactProps {
  order: OrderListItemDto;
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}

/**
 * Column-sized sibling of `OrderCard`: same data, same badges, trimmed to the
 * meta a ~250px kanban column can hold without scrolling sideways.
 */
export function OrderCardCompact({ order, draggable, onDragStart, onDragEnd }: OrderCardCompactProps) {
  const navigate = useNavigate();
  const status = statusBadge(order.status, order.flags);
  const type = typeBadge(order.type);
  const isFlagged = order.flags.length > 0;

  function goToDetail() {
    if (order.isDraft) return;
    navigate(`/orders/${order.number}`);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (order.isDraft) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      goToDetail();
    }
  }

  return (
    <Card
      role={order.isDraft ? undefined : 'button'}
      tabIndex={order.isDraft ? undefined : 0}
      onClick={order.isDraft ? undefined : goToDetail}
      onKeyDown={handleKeyDown}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      accent={!order.isDraft && isFlagged ? 'red' : undefined}
      className={clsx(
        'flex flex-col gap-2 p-3',
        order.isDraft && 'border-dashed opacity-75',
        !order.isDraft && 'cursor-pointer hover:border-fc-blue',
        draggable && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="text-[13px] font-extrabold text-fc-blue-dark">{order.number}</span>
        <Badge variant={type.variant}>{type.label}</Badge>
      </div>

      {order.refN && (
        <div className="break-words text-[11px] text-fc-muted">
          <span className="font-medium text-fc-ink">Ref N:</span> {order.refN}
        </div>
      )}
      {order.subOrders.length > 0 && (
        <div className="text-[11px] text-fc-muted">{order.subOrders.length} sub-orders</div>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-fc-muted">
        <span className="font-medium text-fc-ink">{order.hubName}</span>
        <span>·</span>
        <span>{formatDate(order.scheduledAt)}</span>
        <span>·</span>
        <QtyCell declaredQty={order.declaredQty} actualQty={order.actualQty} qtyLabel={order.qtyLabel} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-fc-border pt-2 text-[11px]">
        <Badge variant={status.variant} className="shrink-0">
          {status.label}
        </Badge>
        <span className={clsx('min-w-0 flex-1 truncate font-semibold', isFlagged ? 'text-fc-red' : 'text-fc-muted')}>
          {isFlagged && '⚠ '}
          {order.nextAction ?? '—'}
        </span>
      </div>
    </Card>
  );
}
