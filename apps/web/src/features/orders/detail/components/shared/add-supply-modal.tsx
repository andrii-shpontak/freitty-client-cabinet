import { useState, type FormEvent } from 'react';
import { SUPPLY_CATEGORIES, SupplyCategory, createSupplyInputSchema } from '@freitty/contracts';
import { Button } from '../../../../../components/ui/button';
import { Spinner } from '../../../../../components/ui/spinner';
import { FormField, INPUT_CLASS } from '../../../create/components/form-field';
import { dollarsToCents } from '../../lib/money-input';
import { SUPPLY_CATEGORY_LABELS } from './labels';
import { Modal } from './modal';
import { useAddSupply } from '../../hooks/use-order-actions';

interface AddSupplyModalProps {
  orderNumber: string;
  open: boolean;
  onClose: () => void;
}

interface SupplyFormState {
  sku: string;
  category: SupplyCategory;
  qty: string;
  unitPrice: string;
}

function emptyForm(): SupplyFormState {
  return { sku: '', category: SupplyCategory.SECUREMENT, qty: '', unitPrice: '' };
}

export function AddSupplyModal({ orderNumber, open, onClose }: AddSupplyModalProps) {
  const [form, setForm] = useState<SupplyFormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const addSupply = useAddSupply(orderNumber);

  const close = () => {
    setForm(emptyForm());
    setErrors({});
    addSupply.reset();
    onClose();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const unitPriceCents = dollarsToCents(form.unitPrice);
    if (unitPriceCents === null) {
      setErrors({ unitPrice: 'Enter an amount like 12 or 12.50.' });
      return;
    }

    const parsed = createSupplyInputSchema.safeParse({
      sku: form.sku,
      category: form.category,
      qty: form.qty.trim() === '' ? Number.NaN : Number(form.qty),
      // Line total is the server's to compute — sending one would let the client
      // disagree with the invoice.
      unitPriceCents,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    addSupply.mutate(parsed.data, { onSuccess: close });
  };

  return (
    <Modal title="Add supply" open={open} onClose={close}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <FormField label="SKU" htmlFor="supply-sku" error={errors.sku} required>
          <input
            id="supply-sku"
            value={form.sku}
            placeholder="Straps 12"
            onChange={(event) => setForm({ ...form, sku: event.target.value })}
            className={INPUT_CLASS(Boolean(errors.sku))}
          />
        </FormField>

        <FormField label="Category" htmlFor="supply-category" error={errors.category} required>
          <select
            id="supply-category"
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value as SupplyCategory })}
            className={INPUT_CLASS(Boolean(errors.category))}
          >
            {SUPPLY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {SUPPLY_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </FormField>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Q-ty" htmlFor="supply-qty" error={errors.qty} required>
            <input
              id="supply-qty"
              type="number"
              min={1}
              step={1}
              value={form.qty}
              onChange={(event) => setForm({ ...form, qty: event.target.value })}
              className={INPUT_CLASS(Boolean(errors.qty))}
            />
          </FormField>
          <FormField
            label="Unit price ($)"
            htmlFor="supply-unit-price"
            error={errors.unitPrice ?? errors.unitPriceCents}
            required
          >
            <input
              id="supply-unit-price"
              inputMode="decimal"
              placeholder="12.50"
              value={form.unitPrice}
              onChange={(event) => setForm({ ...form, unitPrice: event.target.value })}
              className={INPUT_CLASS(Boolean(errors.unitPrice ?? errors.unitPriceCents))}
            />
          </FormField>
        </div>

        {addSupply.isError && (
          <p className="text-[12px] font-medium text-fc-red">
            {addSupply.error instanceof Error ? addSupply.error.message : 'Could not add the supply.'}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={addSupply.isPending}>
            {addSupply.isPending ? <Spinner size="sm" /> : 'Add supply'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
