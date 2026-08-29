import type { KeyboardEvent, MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { OrderType, UserRole, type OrderListItemDto } from '@freitty/contracts';
import { Badge } from '../../../../components/ui/badge';
import { Card } from '../../../../components/ui/card';
import { statusBadge, typeBadge, formatDate } from '../../../../lib/order-display';
import { SERVICE_LABELS } from '../../../../lib/domain-labels';
import { QtyCell } from './qty-cell';

export interface OrderCardProps {
  order: OrderListItemDto;
}

function subtitle(order: OrderListItemDto): string {
  if (order.type === OrderType.CONSOLIDATION) {
    return order.isDraft ? 'Consolidation · incomplete' : `Consolidation · ${order.subOrderCount} sub`;
  }
  const service = order.services[0];
  return service ? `Cross-Dock · ${SERVICE_LABELS[service]}` : 'Cross-Dock';
}

/** Stops a nested interactive element (details/summary, delete button, draft link) from also triggering the card's own navigation. */
function stopPropagation(event: MouseEvent) {
  event.stopPropagation();
}

function RefN({ order }: { order: OrderListItemDto }) {
  if (order.subOrders.length > 0) {
    return (
      <details onClick={stopPropagation} className="inline-block align-middle">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded border border-fc-border px-1.5 py-0.5 text-[10px] font-semibold text-fc-muted marker:content-none">
          Ref N
          <span className="rounded-full bg-fc-bg-alt px-1 text-fc-ink">{order.subOrders.length}</span>
        </summary>
        <div className="mt-1.5 flex flex-col gap-1 rounded-md border border-fc-border bg-fc-bg p-2 text-[11px]">
          {order.subOrders.map((sub) => (
            <div key={sub.code} className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-fc-blue-dark">{sub.code}</span>
              <span className="text-fc-muted">{sub.refN}</span>
              <span className="text-fc-muted">{sub.palletQty} pallets</span>
              {sub.flags.length > 0 && <em className="font-semibold not-italic text-fc-red">⚠ alert</em>}
            </div>
          ))}
        </div>
      </details>
    );
  }
  if (order.refN) {
    return (
      <span className="break-words text-[11px] text-fc-muted">
        <span className="font-medium text-fc-ink">Ref N:</span> {order.refN}
      </span>
    );
  }
  return null;
}

/**
 * Reproduces `.order-card` from the mockup (refs/Freitty_For_Candidate.html, §02 Order List).
 * Non-draft cards navigate to the detail page; drafts use their own "Continue editing" link instead.
 */
export function OrderCard({ order }: OrderCardProps) {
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
      accent={!order.isDraft && isFlagged ? 'red' : undefined}
      className={clsx(
        'flex flex-col gap-3',
        order.isDraft ? 'border-dashed opacity-75' : 'cursor-pointer hover:border-fc-blue',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-extrabold text-fc-blue-dark">{order.number}</span>
            <RefN order={order} />
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-fc-muted">{subtitle(order)}</div>
          {!order.isDraft && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-fc-muted">
              <span>by</span>
              <span className="flex items-center gap-1 rounded-full bg-fc-bg-alt py-0.5 pl-0.5 pr-2 font-semibold text-fc-ink">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-fc-blue text-[9px] font-bold text-white">
                  {order.createdBy.shortCode}
                </span>
                {order.createdBy.name}
              </span>
              <span>{order.createdBy.role === UserRole.ADMIN ? 'Admin' : 'Dispatcher'}</span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-1">
          {order.isDraft ? (
            <Badge variant="done">DRAFT</Badge>
          ) : (
            <>
              <Badge variant={type.variant}>{type.label}</Badge>
              <Badge variant={status.variant}>{status.label}</Badge>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-fc-border pt-3 text-[12px] sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fc-muted">Hub</div>
          <div className="font-medium text-fc-ink">{order.hubName}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fc-muted">Date</div>
          <div className="font-medium text-fc-ink">{formatDate(order.scheduledAt)}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fc-muted">Q-ty</div>
          <div className="font-medium text-fc-ink">
            <QtyCell declaredQty={order.declaredQty} actualQty={order.actualQty} qtyLabel={order.qtyLabel} />
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fc-muted">Carrier</div>
          <div className="font-medium text-fc-ink">{order.carrierLabel}</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-fc-border pt-2.5 text-[12px]">
        {order.isDraft ? (
          <Link
            to={`/orders/new?draft=${order.number}`}
            onClick={stopPropagation}
            className="min-w-0 flex-1 truncate font-semibold text-fc-blue hover:underline"
          >
            Continue editing →
          </Link>
        ) : (
          <div className={clsx('min-w-0 flex-1 truncate font-semibold', isFlagged ? 'text-fc-red' : 'text-fc-ink')}>
            {isFlagged && '⚠ '}
            {order.nextAction ?? '—'}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-2.5 text-[13px] text-fc-muted" onClick={stopPropagation}>
          {order.isDraft ? (
            <button type="button" aria-label="Delete draft" className="hover:text-fc-red">
              🗑
            </button>
          ) : (
            <>
              <span title={`${order.counts.comments} comments`}>💬{order.counts.comments > 0 ? order.counts.comments : ''}</span>
              <span title={`${order.counts.photos} photos`}>📷{order.counts.photos > 0 ? order.counts.photos : ''}</span>
              <span title="Documents">📄</span>
              <span title="Print">🖨</span>
              <span title="Timeline">⏱</span>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
