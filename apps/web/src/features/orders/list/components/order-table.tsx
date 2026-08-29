import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import type { OrderListItemDto } from '@freitty/contracts';
import { Badge } from '../../../../components/ui/badge';
import { Table, type TableColumn } from '../../../../components/ui/table';
import { statusBadge, typeBadge, formatDate } from '../../../../lib/order-display';
import { QtyCell } from './qty-cell';

export interface OrderTableProps {
  orders: OrderListItemDto[];
}

/** The `☰ Table` view switcher option — same rows as the cards, condensed to one line each. */
export function OrderTable({ orders }: OrderTableProps) {
  const navigate = useNavigate();

  const columns: TableColumn<OrderListItemDto>[] = [
    {
      key: 'number',
      header: 'Order#',
      render: (order) => (
        <button
          type="button"
          onClick={() => navigate(order.isDraft ? `/orders/new?draft=${order.number}` : `/orders/${order.number}`)}
          className="font-bold text-fc-blue-dark hover:underline"
        >
          {order.number}
        </button>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (order) => {
        const type = typeBadge(order.type);
        return <Badge variant={type.variant}>{type.label}</Badge>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (order) => {
        if (order.isDraft) return <Badge variant="done">DRAFT</Badge>;
        const status = statusBadge(order.status, order.flags);
        return <Badge variant={status.variant}>{status.label}</Badge>;
      },
    },
    { key: 'hub', header: 'Hub', render: (order) => order.hubName },
    { key: 'date', header: 'Date', render: (order) => formatDate(order.scheduledAt) },
    {
      key: 'qty',
      header: 'Q-ty',
      render: (order) => <QtyCell declaredQty={order.declaredQty} actualQty={order.actualQty} qtyLabel={order.qtyLabel} />,
    },
    { key: 'carrier', header: 'Carrier', render: (order) => order.carrierLabel },
    {
      key: 'nextAction',
      header: 'Next action',
      render: (order) => {
        if (order.isDraft) {
          return (
            <Link to={`/orders/new?draft=${order.number}`} className="font-semibold text-fc-blue hover:underline">
              Continue editing →
            </Link>
          );
        }
        const isFlagged = order.flags.length > 0;
        return (
          <span className={clsx('font-semibold', isFlagged ? 'text-fc-red' : 'text-fc-ink')}>
            {isFlagged && '⚠ '}
            {order.nextAction ?? '—'}
          </span>
        );
      },
    },
  ];

  return (
    <div className="overflow-hidden rounded-[10px] border border-fc-border">
      <Table
        columns={columns}
        data={orders}
        getRowKey={(order) => order.number}
        emptyMessage="No orders match these filters."
        minWidth="min-w-[880px]"
      />
    </div>
  );
}
