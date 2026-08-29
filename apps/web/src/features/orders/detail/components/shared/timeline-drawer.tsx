import type { OrderTimelineEntryDto } from '@freitty/contracts';
import { Spinner } from '../../../../../components/ui/spinner';
import { ErrorState } from '../../../../../components/ui/error-state';
import { formatDate } from '../../../../../lib/order-display';
import { useOrderTimeline } from '../../hooks/use-order-timeline';

interface TimelineDrawerProps {
  orderNumber: string;
  open: boolean;
  onClose: () => void;
}

const EVENT_ICONS: Record<OrderTimelineEntryDto['kind'], string> = {
  CREATED: '🆕',
  SUBMITTED: '📨',
  STATUS_CHANGED: '🔄',
  OPERATION_ADDED: '📦',
  PHOTO_ADDED: '📷',
  PAID: '💳',
  NOTE_ADDED: '📝',
};

/** Fed by GET /orders/:number/timeline — the one icon-bar action that is real. */
export function TimelineDrawer({ orderNumber, open, onClose }: TimelineDrawerProps) {
  const { data, isLoading, isError, refetch } = useOrderTimeline(orderNumber, open);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close timeline"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />
      <aside className="relative z-10 flex h-full w-full flex-col overflow-y-auto border-l border-fc-border bg-white p-4 shadow-xl sm:w-[360px] sm:p-5">
        <div className="mb-4 flex min-w-0 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-[15px] font-bold text-fc-sidebar">🕘 Timeline · {orderNumber}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fc-muted hover:bg-fc-bg-alt hover:text-fc-ink"
          >
            ✕
          </button>
        </div>

        {isLoading && (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        )}

        {isError && <ErrorState message="Couldn't load the timeline." onRetry={() => void refetch()} />}

        {data && data.length === 0 && (
          <div className="py-8 text-center text-[13px] text-fc-muted">No events yet.</div>
        )}

        {data && data.length > 0 && (
          <ol className="space-y-4">
            {data.map((entry) => (
              <li key={entry.id} className="flex gap-3">
                <span className="text-base" aria-hidden>
                  {EVENT_ICONS[entry.kind]}
                </span>
                <div className="flex-1">
                  <div className="text-[13px] font-semibold text-fc-ink">{entry.label}</div>
                  <div className="text-[11px] text-fc-muted">
                    {formatDate(entry.occurredAt, { withTime: true })}
                    {entry.actor && <> · {entry.actor.name}</>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
