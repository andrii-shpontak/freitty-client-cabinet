import { useState, type DragEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import type { OrderStatus, PipelineColumnDto, PipelineQuery } from '@freitty/contracts';
import { ErrorState } from '../../../../components/ui/error-state';
import { Spinner } from '../../../../components/ui/spinner';
import { useAuth } from '../../../auth/auth-context';
import { ApiError } from '../../../../lib/api-client';
import { dropTargetStatus } from '../lib/pipeline-transitions';
import { usePipeline, useMoveOrderStatus } from '../lib/use-pipeline';
import { OrderCardCompact } from './order-card-compact';

interface DragState {
  number: string;
  /** The one column this card may legally land on, resolved once at drag start. */
  target: OrderStatus;
}

interface PipelineColumnProps {
  column: PipelineColumnDto;
  drag: DragState | null;
  onDropCard: (target: OrderStatus) => void;
  children: ReactNode;
}

function PipelineColumn({ column, drag, onDropCard, children }: PipelineColumnProps) {
  const [isOver, setIsOver] = useState(false);
  const isTarget = drag !== null && drag.target === column.status;
  const isBlocked = drag !== null && !isTarget;

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    // Without preventDefault the browser refuses the drop and shows the "no-drop"
    // cursor — which is exactly what an illegal column should do.
    if (!isTarget) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setIsOver(true);
  }

  return (
    <div
      role="group"
      aria-label={`${column.label}, ${column.total} orders`}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        if (!isTarget) return;
        event.preventDefault();
        setIsOver(false);
        onDropCard(column.status);
      }}
      className={clsx(
        'flex w-[260px] shrink-0 flex-col rounded-[10px] border bg-fc-bg transition-colors sm:w-[280px] lg:w-[250px]',
        isTarget ? 'border-fc-blue border-dashed bg-fc-blue/5' : 'border-fc-border',
        isTarget && isOver && 'bg-fc-blue/10',
        isBlocked && 'opacity-40',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-fc-border px-3 py-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-fc-ink">{column.label}</span>
        <span className="rounded-full bg-fc-bg-alt px-2 py-0.5 text-[11px] font-semibold text-fc-muted">
          {column.total}
        </span>
      </div>
      <div className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto p-2">{children}</div>
    </div>
  );
}

export interface OrderPipelineProps {
  query: PipelineQuery;
}

/**
 * The 7-column kanban from the mockup (§02 Order List, Pipeline note). Drag-and-drop
 * uses the native HTML5 API on purpose — the cards are plain divs and a board this
 * small does not justify a drag library in the bundle. Every drag has a keyboard-only
 * twin: the same move is one button under the card, because a pointer gesture is the
 * only way to reach a status change otherwise.
 */
export function OrderPipeline({ query }: OrderPipelineProps) {
  const { user } = useAuth();
  const pipelineQuery = usePipeline(query);
  const moveOrder = useMoveOrderStatus(query);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moveNotice, setMoveNotice] = useState<string | null>(null);

  // The board's own labels, so a move names the target column exactly as its header does
  // instead of keeping a second copy of the status vocabulary on the client.
  const labelFor = (status: OrderStatus) =>
    pipelineQuery.data?.columns.find((column) => column.status === status)?.label ?? status;

  const move = (number: string, target: OrderStatus) => {
    setMoveError(null);
    setMoveNotice(null);
    moveOrder.mutate(
      { number, to: target },
      {
        onSuccess: () => setMoveNotice(`${number} moved to ${labelFor(target)}.`),
        onError: (error) => {
          setMoveError(
            error instanceof ApiError
              ? `${number} could not be moved: ${error.message}`
              : `${number} could not be moved. Please try again.`,
          );
        },
      },
    );
  };

  const handleDrop = (target: OrderStatus) => {
    const dragged = drag;
    setDrag(null);
    if (!dragged || dragged.target !== target) return;
    move(dragged.number, target);
  };

  if (pipelineQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  if (pipelineQuery.isError || !pipelineQuery.data) {
    return <ErrorState message="Could not load the pipeline." onRetry={() => void pipelineQuery.refetch()} />;
  }

  return (
    <div>
      {/* A card changing column is silent to a screen reader, so each move says so here. */}
      <div aria-live="polite" className="sr-only">
        {moveNotice}
      </div>

      {moveError && (
        <div
          role="alert"
          className="mb-3 rounded-md border border-fc-red/30 bg-fc-badge-alert-bg px-3 py-2 text-[12px] font-semibold text-fc-badge-alert-text"
        >
          ⚠ {moveError}
        </div>
      )}

      <div role="group" aria-label="Order pipeline" className="flex gap-3 overflow-x-auto pb-3">
        {pipelineQuery.data.columns.map((column) => (
          <PipelineColumn key={column.status} column={column} drag={drag} onDropCard={handleDrop}>
            {column.orders.length === 0 ? (
              <div className="rounded-md border border-dashed border-fc-border py-6 text-center text-[11px] text-fc-muted">
                No orders
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {column.orders.map((order) => {
                  const target = dropTargetStatus(order, user);
                  return (
                    <li key={order.number} className="flex flex-col gap-1">
                      <OrderCardCompact
                        order={order}
                        draggable={target !== null}
                        onDragStart={(event) => {
                          if (target === null) return;
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', order.number);
                          setDrag({ number: order.number, target });
                        }}
                        onDragEnd={() => setDrag(null)}
                      />
                      {target !== null && (
                        <button
                          type="button"
                          // Sibling of the card, never a child: the card is itself a
                          // role="button" that opens the order, and nesting would make
                          // both unreachable to assistive tech.
                          onClick={() => move(order.number, target)}
                          disabled={moveOrder.isPending}
                          aria-label={`Move ${order.number} to ${labelFor(target)}`}
                          className="rounded-md border border-fc-border bg-white px-2 py-1 text-[11px] font-semibold text-fc-blue-dark transition-colors hover:border-fc-blue hover:bg-fc-blue/5 disabled:opacity-50"
                        >
                          ↦ {labelFor(target)}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </PipelineColumn>
        ))}
      </div>
    </div>
  );
}
