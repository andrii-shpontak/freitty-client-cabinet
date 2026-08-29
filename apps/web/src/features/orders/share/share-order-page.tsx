import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { SharedOrderDto } from '@freitty/contracts';
import { Badge } from '../../../components/ui/badge';
import { Spinner } from '../../../components/ui/spinner';
import { Table, type TableColumn } from '../../../components/ui/table';
import { formatDate, statusBadge, typeBadge } from '../../../lib/order-display';
import { useSharedOrder } from './use-shared-order';

const EM_DASH = '—';

const subOrderColumns: TableColumn<SharedOrderDto['subOrders'][number]>[] = [
  { key: 'code', header: 'Sub-order', render: (sub) => <span className="font-semibold">{sub.code}</span> },
  { key: 'refN', header: 'Ref N', render: (sub) => sub.refN },
  { key: 'palletQty', header: 'Pallets', align: 'right', render: (sub) => sub.palletQty },
];

function ShareRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-fc-border py-2.5 text-[13px] last:border-b-0">
      <span className="text-fc-muted">{label}</span>
      <span className="text-right font-semibold text-fc-ink">{value}</span>
    </div>
  );
}

function ShareFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-fc-bg-alt p-4">
      <div className="w-full max-w-lg">
        <div className="mb-4 flex items-center justify-center gap-2 text-[15px] font-bold text-fc-sidebar">
          <span aria-hidden>📦</span> Freitty
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Public read-only view behind a share token (`/share/:token`) — mounted outside
 * `RequireAuth` and outside the app shell. It shows only what
 * `GET /orders/shared/:token` returns: no money, no people, no internal notes.
 */
export function SharePage() {
  const { token = '' } = useParams<{ token: string }>();
  const { data, isLoading, isError } = useSharedOrder(token);

  if (isLoading) {
    return (
      <ShareFrame>
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      </ShareFrame>
    );
  }

  if (isError || !data) {
    return (
      <ShareFrame>
        <div className="rounded-[10px] border border-fc-border bg-white p-8 text-center">
          <div className="mb-2 text-3xl" aria-hidden>
            🔗
          </div>
          <div className="text-[15px] font-semibold text-fc-ink">This link is no longer valid</div>
          <p className="mt-1.5 text-[13px] text-fc-muted">
            Share links expire. Ask the sender for a fresh one.
          </p>
        </div>
      </ShareFrame>
    );
  }

  const type = typeBadge(data.type);
  const status = statusBadge(data.status);

  return (
    <ShareFrame>
      <div className="overflow-hidden rounded-[10px] border border-fc-border bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-fc-border px-4 py-4 sm:px-5">
          <strong className="min-w-0 break-all text-[15px] text-fc-sidebar">{data.number}</strong>
          <Badge variant={type.variant}>{type.label}</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>

        <div className="px-4 py-2 sm:px-5">
          <ShareRow label="Ref N" value={data.refN ?? EM_DASH} />
          <ShareRow label="Hub" value={data.hubName} />
          <ShareRow label="Scheduled" value={formatDate(data.scheduledAt, { withTime: true })} />
          <ShareRow label="Quantity" value={data.qtyLabel} />
          <ShareRow label="Destination" value={data.destination ?? EM_DASH} />
          <ShareRow label="Carrier" value={data.carrierLabel} />
          <ShareRow label="Trailer" value={data.trailerSummary ?? EM_DASH} />
        </div>

        {data.subOrders.length > 0 && (
          <div className="border-t border-fc-border">
            <Table
              columns={subOrderColumns}
              data={data.subOrders}
              getRowKey={(sub) => sub.code}
              emptyMessage="No sub-orders."
            />
          </div>
        )}
      </div>

      <p className="mt-3 text-center text-[11px] text-fc-muted">
        Read-only shipment status shared from the Freitty client cabinet.
      </p>
    </ShareFrame>
  );
}

export default SharePage;
