import { useState, type DragEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import type { OrderStatus, PipelineColumnDto } from '@freitty/contracts';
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
      onDragOver={handleDragOver}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        if (!isTarget) return;
        event.preventDefault();
        setIsOver(false);
        onDropCard(column.status);
      }}
      className={clsx(
        'flex w-[250px] shrink-0 flex-col rounded-[10px] border bg-fc-bg transition-colors',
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

/**
 * The 7-column kanban from the mockup (§02 Order List, Pipeline note). Drag-and-drop
 * uses the native HTML5 API on purpose — the cards are plain divs and a board this
 * small does not justify a drag library in the bundle.
 */
export function OrderPipeline() {
  const { user } = useAuth();
  const pipelineQuery = usePipeline();
  const moveOrder = useMoveOrderStatus();
  const [drag, setDrag] = useState<DragState | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const handleDrop = (target: OrderStatus) => {
    const dragged = drag;
    setDrag(null);
    if (!dragged || dragged.target !== target) return;
    setMoveError(null);
    moveOrder.mutate(
      { number: dragged.number, to: target },
      {
        onError: (error) => {
          setMoveError(
            error instanceof ApiError
              ? `${dragged.number} could not be moved: ${error.message}`
              : `${dragged.number} could not be moved. Please try again.`,
          );
        },
      },
    );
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
      {moveError && (
        <div className="mb-3 rounded-md border border-fc-red/30 bg-fc-badge-alert-bg px-3 py-2 text-[12px] font-semibold text-fc-badge-alert-text">
          ⚠ {moveError}
        </div>
      )}

      <div className="flex gap-3 overflow-x-auto pb-3">
        {pipelineQuery.data.columns.map((column) => (
          <PipelineColumn key={column.status} column={column} drag={drag} onDropCard={handleDrop}>
            {column.orders.length === 0 ? (
              <div className="rounded-md border border-dashed border-fc-border py-6 text-center text-[11px] text-fc-muted">
                No orders
              </div>
            ) : (
              column.orders.map((order) => {
                const target = dropTargetStatus(order, user);
                return (
                  <OrderCardCompact
                    key={order.number}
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
                );
              })
            )}
          </PipelineColumn>
        ))}
      </div>
    </div>
  );
}
