import type { SupplyDto } from '@freitty/contracts';
import { Badge } from '../../../../../components/ui/badge';
import { Button } from '../../../../../components/ui/button';
import { Table, type TableColumn } from '../../../../../components/ui/table';
import { formatMoney } from '../../../../../lib/order-display';
import { SUPPLY_CATEGORY_BADGE_VARIANT, SUPPLY_CATEGORY_LABELS } from './labels';

interface SuppliesTableProps {
  supplies: SupplyDto[];
  subtotalCents: number;
}

const columns: TableColumn<SupplyDto>[] = [
  { key: 'sku', header: 'SKU', render: (s) => s.sku },
  {
    key: 'category',
    header: 'Category',
    render: (s) => (
      <Badge variant={SUPPLY_CATEGORY_BADGE_VARIANT[s.category]}>{SUPPLY_CATEGORY_LABELS[s.category]}</Badge>
    ),
  },
  { key: 'qty', header: 'Q-ty', align: 'right', render: (s) => <span className="font-semibold">{s.qty}</span> },
  { key: 'unitPrice', header: 'Unit $', align: 'right', render: (s) => formatMoney(s.unitPriceCents) },
  {
    key: 'lineTotal',
    header: 'Line total',
    align: 'right',
    render: (s) => <span className="font-semibold">{formatMoney(s.lineTotalCents)}</span>,
  },
  {
    key: 'action',
    header: 'Action',
    // Display-only — no edit/delete flow exists in this build.
    render: () => <span className="text-gray-400">✏️ · 🗑</span>,
  },
];

export function SuppliesTable({ supplies, subtotalCents }: SuppliesTableProps) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-fc-border bg-white">
      <div className="flex items-center justify-between border-b border-fc-border px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <strong className="text-fc-sidebar">Supplies</strong>
          <span className="text-[11px] text-fc-muted">mandatory stock items purchased as Platform Sale</span>
        </div>
        <Button
          variant="secondary"
          disabled
          title="Adding supplies is not part of this build yet"
          className="px-2.5 py-1 text-xs"
        >
          + Supply
        </Button>
      </div>
      <div className="overflow-x-auto">
        <Table columns={columns} data={supplies} getRowKey={(s) => s.id} emptyMessage="No supplies added yet." />
      </div>
      {supplies.length > 0 && (
        <div className="flex items-center justify-between border-t border-fc-border bg-fc-bg px-3.5 py-2.5 text-[12px]">
          <span className="font-semibold text-fc-muted">Supply subtotal</span>
          <span className="flex items-center gap-3">
            <strong className="text-fc-sidebar">{formatMoney(subtotalCents)}</strong>
            <span className="text-[11px] text-fc-muted">→ Invoice line items</span>
          </span>
        </div>
      )}
    </div>
  );
}
