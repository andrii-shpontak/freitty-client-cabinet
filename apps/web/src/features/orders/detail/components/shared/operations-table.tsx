import { useState } from 'react';
import { OperationKind, type OperationDto } from '@freitty/contracts';
import { Badge } from '../../../../../components/ui/badge';
import { Button } from '../../../../../components/ui/button';
import { Table, type TableColumn } from '../../../../../components/ui/table';
import { formatDate } from '../../../../../lib/order-display';
import { OPERATION_KIND_LABELS } from './labels';
import { AddOperationModal } from './add-operation-modal';

interface OperationsTableProps {
  orderNumber: string;
  operations: OperationDto[];
}

const columns: TableColumn<OperationDto>[] = [
  {
    key: 'kind',
    header: 'Operation',
    render: (op) =>
      op.kind === OperationKind.DISPOSAL ? (
        <Badge variant="alert">{OPERATION_KIND_LABELS[op.kind]}</Badge>
      ) : (
        <span>
          {op.billable && <span className="mr-1 font-bold text-fc-green">$</span>}
          {OPERATION_KIND_LABELS[op.kind]}
        </span>
      ),
  },
  { key: 'trailer', header: 'Trailer', render: (op) => op.trailer ?? '—' },
  {
    key: 'qty',
    header: 'Q-ty',
    align: 'right',
    render: (op) => (
      <span className={op.kind === OperationKind.DISPOSAL ? 'font-semibold text-fc-red' : 'font-semibold text-fc-blue'}>
        {op.qty}
      </span>
    ),
  },
  { key: 'unit', header: 'Unit', render: (op) => op.unitLabel },
  {
    key: 'appliedAt',
    header: 'Applied at',
    render: (op) => <span className="text-fc-muted">{formatDate(op.appliedAt, { withTime: true })}</span>,
  },
  {
    key: 'action',
    header: 'Action',
    // Display-only — no comment/photo modal exists in this build, so these icons
    // don't render as buttons (nothing they could do without faking it).
    render: (op) => (
      <span className="text-gray-400">
        💬 {op.commentCount} · 📷 {op.photoCount} · ⧉ · 🗑
      </span>
    ),
  },
];

export function OperationsTable({ orderNumber, operations }: OperationsTableProps) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className="mb-3.5 overflow-hidden rounded-[10px] border border-fc-border bg-white">
      <div className="flex items-center justify-between border-b border-fc-border px-3.5 py-3">
        <div className="font-bold text-fc-sidebar">Operations</div>
        <Button variant="secondary" onClick={() => setAddOpen(true)} className="px-2.5 py-1 text-xs">
          + Operation
        </Button>
      </div>
      <div className="overflow-x-auto">
        <Table
          columns={columns}
          data={operations}
          getRowKey={(op) => op.id}
          emptyMessage="No operations recorded yet."
        />
      </div>
      <AddOperationModal orderNumber={orderNumber} open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
