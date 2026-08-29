import { useState, type FormEvent } from 'react';
import {
  OPERATION_KINDS,
  OperationKind,
  UNIT_TYPES,
  UnitType,
  createOperationInputSchema,
} from '@freitty/contracts';
import { Button } from '../../../../../components/ui/button';
import { Spinner } from '../../../../../components/ui/spinner';
import { FormField, INPUT_CLASS } from '../../../create/components/form-field';
import { datetimeLocalToIso } from '../../../create/order-form-state';
import { OPERATION_KIND_LABELS, UNIT_TYPE_LABELS } from './labels';
import { Modal } from './modal';
import { useAddOperation } from '../../hooks/use-order-actions';

interface AddOperationModalProps {
  orderNumber: string;
  open: boolean;
  onClose: () => void;
}

interface OperationFormState {
  kind: OperationKind;
  trailer: string;
  qty: string;
  unitType: UnitType;
  appliedAt: string;
  billable: boolean;
}

function emptyForm(): OperationFormState {
  return {
    kind: OperationKind.UNLOADING,
    trailer: '',
    qty: '',
    unitType: UnitType.STANDARD,
    appliedAt: '',
    billable: false,
  };
}

export function AddOperationModal({ orderNumber, open, onClose }: AddOperationModalProps) {
  const [form, setForm] = useState<OperationFormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const addOperation = useAddOperation(orderNumber);

  const close = () => {
    setForm(emptyForm());
    setErrors({});
    addOperation.reset();
    onClose();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createOperationInputSchema.safeParse({
      kind: form.kind,
      trailer: form.trailer.trim() || undefined,
      qty: form.qty.trim() === '' ? Number.NaN : Number(form.qty),
      unitType: form.unitType,
      // Omitted rather than defaulted client-side: the server stamps "now".
      appliedAt: form.appliedAt ? datetimeLocalToIso(form.appliedAt) : undefined,
      billable: form.billable,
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
    addOperation.mutate(parsed.data, { onSuccess: close });
  };

  return (
    <Modal title="Add operation" open={open} onClose={close}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <FormField label="Operation" htmlFor="operation-kind" error={errors.kind} required>
          <select
            id="operation-kind"
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value as OperationKind })}
            className={INPUT_CLASS(Boolean(errors.kind))}
          >
            {OPERATION_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {OPERATION_KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </FormField>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Q-ty" htmlFor="operation-qty" error={errors.qty} required>
            <input
              id="operation-qty"
              type="number"
              min={1}
              step={1}
              value={form.qty}
              onChange={(event) => setForm({ ...form, qty: event.target.value })}
              className={INPUT_CLASS(Boolean(errors.qty))}
            />
          </FormField>
          <FormField label="Unit" htmlFor="operation-unit" error={errors.unitType} required>
            <select
              id="operation-unit"
              value={form.unitType}
              onChange={(event) => setForm({ ...form, unitType: event.target.value as UnitType })}
              className={INPUT_CLASS(Boolean(errors.unitType))}
            >
              {UNIT_TYPES.map((unit) => (
                <option key={unit} value={unit}>
                  {UNIT_TYPE_LABELS[unit]}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField label="Trailer" htmlFor="operation-trailer" error={errors.trailer}>
          <input
            id="operation-trailer"
            value={form.trailer}
            placeholder="TRL-8830"
            onChange={(event) => setForm({ ...form, trailer: event.target.value })}
            className={INPUT_CLASS(Boolean(errors.trailer))}
          />
        </FormField>

        <FormField label="Applied at" htmlFor="operation-applied-at" error={errors.appliedAt}>
          <input
            id="operation-applied-at"
            type="datetime-local"
            value={form.appliedAt}
            onChange={(event) => setForm({ ...form, appliedAt: event.target.value })}
            className={INPUT_CLASS(Boolean(errors.appliedAt))}
          />
          <p className="mt-1 text-[11px] text-fc-muted">Leave empty to stamp the current time.</p>
        </FormField>

        <label className="flex items-center gap-2 text-[13px] text-fc-ink">
          <input
            type="checkbox"
            checked={form.billable}
            onChange={(event) => setForm({ ...form, billable: event.target.checked })}
          />
          Billable
        </label>

        {addOperation.isError && (
          <p className="text-[12px] font-medium text-fc-red">
            {addOperation.error instanceof Error ? addOperation.error.message : 'Could not add the operation.'}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={addOperation.isPending}>
            {addOperation.isPending ? <Spinner size="sm" /> : 'Add operation'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
