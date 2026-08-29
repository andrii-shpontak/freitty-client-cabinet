import type { KeyboardEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { OrderFlag, OrderType, UserRole, type OrderListItemDto } from '@freitty/contracts';
import { Badge } from '../../../components/ui/badge';
import { Card } from '../../../components/ui/card';
import { formatDate, statusBadge, typeBadge } from '../../../lib/order-display';
import { avatarColor, roleLabel, serviceLabel } from '../lib/display-helpers';

export interface OrderSummaryCardProps {
  order: OrderListItemDto;
}

interface BodyCell {
  key: string;
  label: string;
  value: ReactNode;
  wide?: boolean;
}

function QtyValue({ order }: { order: OrderListItemDto }) {
  if (order.actualQty != null) {
    const isShort = order.actualQty < order.declaredQty;
    return (
      <>
        {order.declaredQty} decl · <span className={isShort ? 'text-fc-orange' : undefined}>{order.actualQty} actual</span>
      </>
    );
  }
  return <>{order.qtyLabel}</>;
}

function RefN({ order }: { order: OrderListItemDto }) {
  if (order.subOrders.length > 0) {
    return (
      // Expanding the ref list must not also trigger the card's own click-through navigation.
      <details className="group inline-block" onClick={(event) => event.stopPropagation()}>
        <summary className="inline-flex cursor-pointer list-none items-baseline gap-1 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 select-none marker:content-none group-open:bg-fc-badge-alert-bg">
          <span className="text-[9.5px] font-bold uppercase tracking-wide text-gray-400">Ref N</span>
          <span className="font-mono text-[12.5px] font-extrabold text-fc-accent">{order.subOrders.length} refs</span>
        </summary>
        <div className="mt-2 min-w-[280px] rounded-md border border-[#FECACA] bg-[#FFFBFB] p-2">
          {order.subOrders.map((sub) => (
            <div
              key={sub.code}
              className="grid grid-cols-[90px_1fr_auto] items-baseline gap-2 border-b border-dashed border-fc-badge-alert-bg py-1 text-[10.5px] last:border-b-0"
            >
              <span className="font-mono font-bold text-fc-badge-consol-text">{sub.code}</span>
              <span className="font-mono font-extrabold text-fc-accent">{sub.refN}</span>
              <span className="whitespace-nowrap text-fc-muted">
                {sub.palletQty} pallets
                {sub.flags.includes(OrderFlag.MISSING_PHOTO) && <em className="ml-1 text-fc-red">⚠ missing photo</em>}
              </span>
            </div>
          ))}
        </div>
      </details>
    );
  }

  if (order.refN) {
    return (
      <span className="inline-flex items-baseline gap-1 font-mono">
        <span className="font-sans text-[9.5px] font-bold uppercase tracking-wide text-gray-400">Ref N:</span>
        <span className="text-[13px] font-extrabold text-fc-accent">{order.refN}</span>
      </span>
    );
  }

  return null;
}

export function OrderSummaryCard({ order }: OrderSummaryCardProps) {
  const navigate = useNavigate();
  const type = typeBadge(order.type);
  const status = statusBadge(order.status, order.flags);
  const isAlert = order.flags.includes(OrderFlag.MISSING_PHOTO);

  const openOrder = () => navigate(`/orders/${order.number}`);
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openOrder();
    }
  };

  const cells: BodyCell[] = [
    { key: 'hub', label: 'Hub', value: order.hubName },
    { key: 'date', label: 'Date', value: formatDate(order.scheduledAt, { withTime: true }) },
    { key: 'qty', label: 'Q-ty', value: <QtyValue order={order} /> },
    { key: 'carrier', label: 'Carrier', value: order.carrierLabel },
    {
      key: 'destination',
      label: 'Destination',
      value: order.destination ?? '—',
      wide: !order.trailerSummary,
    },
  ];
  if (order.trailerSummary) {
    cells.push({
      key: 'trailers',
      label: 'Trailers',
      value: (
        <span className="rounded-lg bg-fc-badge-consol-bg px-2 py-px text-[11px] font-extrabold text-fc-badge-consol-text">
          {order.trailerSummary}
        </span>
      ),
    });
  }

  const typeLine =
    order.type === OrderType.CONSOLIDATION
      ? `Consolidation · ${order.subOrderCount} sub-order${order.subOrderCount === 1 ? '' : 's'}`
      : `Cross-Dock${order.services[0] ? ` · ${serviceLabel(order.services[0])}` : ''}`;

  return (
    <Card
      accent={isAlert ? 'red' : undefined}
      role="link"
      tabIndex={0}
      aria-label={`Open order ${order.number}`}
      onClick={openOrder}
      onKeyDown={handleKeyDown}
      className="flex cursor-pointer flex-col gap-2.5 transition-colors hover:border-fc-blue hover:shadow-[0_4px_12px_rgba(31,78,121,0.08)]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-baseline gap-2">
            <div className="text-[15px] font-bold text-fc-blue-dark">{order.number}</div>
            <RefN order={order} />
          </div>
          <div className="text-[11px] text-fc-muted">{typeLine}</div>
          <div className="mt-1 inline-flex flex-wrap items-center gap-1 text-[10.5px] text-fc-muted">
            <span className="text-gray-400">by</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 py-px pr-1.5 pl-px font-bold text-fc-ink">
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-extrabold text-white"
                style={{ backgroundColor: avatarColor(order.createdBy.shortCode) }}
              >
                {order.createdBy.shortCode}
              </span>
              {order.createdBy.name}
            </span>
            <span
              className={
                order.createdBy.role === UserRole.ADMIN
                  ? 'rounded bg-fc-badge-consol-bg px-1 py-px text-[9px] font-extrabold uppercase tracking-wide text-fc-badge-consol-text'
                  : 'rounded bg-fc-badge-prog-bg px-1 py-px text-[9px] font-extrabold uppercase tracking-wide text-fc-badge-prog-text'
              }
            >
              {roleLabel(order.createdBy.role)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Badge variant={type.variant}>{type.label}</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {cells.map((cell) => (
          <div key={cell.key} className={cell.wide ? 'col-span-2' : undefined}>
            <div className="text-fc-muted">{cell.label}</div>
            <div className="font-semibold text-fc-ink">{cell.value}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-dashed border-fc-border pt-2.5 text-xs text-fc-muted">
        <div className={isAlert ? 'font-bold text-fc-red' : undefined}>
          {isAlert && '⚠ '}
          {order.nextAction ? (
            <>
              Next: {order.nextAction}
              {order.nextActionDueLabel && (
                <>
                  {' · '}
                  <strong className="text-fc-sidebar">{order.nextActionDueLabel}</strong>
                </>
              )}
            </>
          ) : (
            '—'
          )}
        </div>
        <div className="flex gap-2">
          <span
            className="flex h-[22px] w-[22px] items-center justify-center rounded bg-fc-bg-alt text-[11px] text-gray-600"
            aria-label={`${order.counts.comments} comments`}
            title={`${order.counts.comments} comments`}
          >
            💬
          </span>
          <span
            className="flex h-[22px] w-[22px] items-center justify-center rounded bg-fc-bg-alt text-[11px] text-gray-600"
            aria-label={`${order.counts.photos} photos`}
            title={`${order.counts.photos} photos`}
          >
            📷
          </span>
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded bg-fc-bg-alt text-[11px] text-gray-600" aria-hidden>
            📄
          </span>
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded bg-fc-bg-alt text-[11px] text-gray-600" aria-hidden>
            🖨
          </span>
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded bg-fc-bg-alt text-[11px] text-gray-600" aria-hidden>
            ⏱
          </span>
        </div>
      </div>
    </Card>
  );
}
