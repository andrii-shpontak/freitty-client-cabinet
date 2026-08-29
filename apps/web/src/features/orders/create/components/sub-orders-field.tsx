import { Button } from '../../../../components/ui/button';
import { emptySubOrderRow } from '../order-form-state';
import type { FormErrors, SubOrderRow } from '../order-form-types';
import { FormField, INPUT_CLASS } from './form-field';

export interface SubOrdersFieldProps {
  rows: SubOrderRow[];
  onChange: (rows: SubOrderRow[]) => void;
  errors: FormErrors;
  /** The real order number once known (draft edit); otherwise the placeholder shown in the mockup. */
  orderNumberForPreview: string;
}

/** Dynamic sub-order builder — code is server-generated as `<order>-N`, shown read-only. */
export function SubOrdersField({ rows, onChange, errors, orderNumberForPreview }: SubOrdersFieldProps) {
  const topLevelError = errors['subOrders'];

  const updateRow = (localId: string, patch: Partial<SubOrderRow>) => {
    onChange(rows.map((row) => (row.localId === localId ? { ...row, ...patch } : row)));
  };

  const removeRow = (localId: string) => {
    onChange(rows.filter((row) => row.localId !== localId));
  };

  const addRow = () => {
    onChange([...rows, emptySubOrderRow()]);
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="block text-[11px] font-bold uppercase tracking-wide text-gray-700">
          Sub-orders <span className="text-fc-accent">*</span>
        </span>
        <Button type="button" variant="ghost" onClick={addRow} className="px-2 py-1 text-[12px]">
          + Add sub-order
        </Button>
      </div>

      {topLevelError && <p className="mb-2 text-[11px] font-medium text-fc-red">{topLevelError}</p>}

      <div className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const refError = errors[`subOrders.${index}.refN`];
          const qtyError = errors[`subOrders.${index}.palletQty`];
          return (
            <div
              key={row.localId}
              className="grid grid-cols-1 items-start gap-3 rounded-md border border-fc-border bg-fc-bg p-3 sm:grid-cols-[100px_1fr_140px_32px]"
            >
              <div>
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-gray-700">Code</span>
                <div className="rounded-md border border-dashed border-fc-border bg-white px-2 py-2 text-[12px] font-semibold text-fc-blue-dark">
                  {orderNumberForPreview}-{index + 1}
                </div>
              </div>
              <FormField label="Ref N" error={refError} required>
                <input
                  value={row.refN}
                  onChange={(e) => updateRow(row.localId, { refN: e.target.value })}
                  placeholder="REF-1001"
                  className={INPUT_CLASS(!!refError)}
                />
              </FormField>
              <FormField label="Pallet qty" error={qtyError} required>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={row.palletQty}
                  onChange={(e) => updateRow(row.localId, { palletQty: e.target.value })}
                  className={INPUT_CLASS(!!qtyError)}
                />
              </FormField>
              <button
                type="button"
                onClick={() => removeRow(row.localId)}
                disabled={rows.length <= 1}
                aria-label="Remove sub-order"
                className="flex h-9 w-9 items-center justify-center rounded-md text-fc-muted hover:bg-fc-bg-alt hover:text-fc-red disabled:cursor-not-allowed disabled:opacity-30 sm:mt-6 sm:h-8 sm:w-8"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
