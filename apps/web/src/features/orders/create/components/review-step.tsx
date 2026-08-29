import type { ReactNode } from 'react';
import { OrderType, type CarrierDto, type HubDto } from '@freitty/contracts';
import { Button } from '../../../../components/ui/button';
import { SERVICE_TYPE_LABELS, TRAILER_TYPE_LABELS, UNIT_TYPE_LABELS } from '../order-form-labels';
import type { OrderFormState } from '../order-form-types';

export interface ReviewAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}

export interface ReviewStepProps {
  form: OrderFormState;
  hubs: HubDto[];
  carriers: CarrierDto[];
  orderNumberForPreview: string;
  onBack: () => void;
  primaryAction: ReviewAction;
  secondaryAction: ReviewAction;
  submitError: string | null;
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-fc-border py-2.5 text-[13px] last:border-b-0 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-fc-muted">{label}</span>
      <span className="min-w-0 break-words text-left font-semibold text-fc-ink sm:text-right">{value}</span>
    </div>
  );
}

export function ReviewStep({
  form,
  hubs,
  carriers,
  orderNumberForPreview,
  onBack,
  primaryAction,
  secondaryAction,
  submitError,
}: ReviewStepProps) {
  const hub = hubs.find((h) => h.code === form.hubCode);
  const carrier = carriers.find((c) => c.id === form.carrierId);
  const carrierLabel = form.carrierMode === 'SELF_PICKUP' ? `Self pickup${form.driverName ? ` · ${form.driverName}` : ''}` : (carrier?.name ?? '—');

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <div>
        <h1 className="mb-1 text-xl font-bold text-fc-sidebar">Review & create</h1>
        <p className="text-[13px] text-fc-muted">Double-check the details below — you can still go back and edit anything.</p>
      </div>

      <div className="rounded-[10px] border border-fc-border bg-white p-4 sm:p-5">
        <SummaryRow label="Order type" value={form.type === OrderType.CONSOLIDATION ? 'Consolidation' : 'Cross-Dock'} />
        <SummaryRow label="Order number" value={orderNumberForPreview} />
        <SummaryRow label="Hub" value={hub ? `${hub.name} (${hub.province})` : '—'} />
        {form.type === OrderType.CROSS_DOCK && <SummaryRow label="Ref N" value={form.refN || '—'} />}
        <SummaryRow label="Scheduled" value={form.scheduledAt ? new Date(form.scheduledAt).toLocaleString('en-US') : '—'} />
        <SummaryRow label="Carrier" value={carrierLabel} />
        <SummaryRow label="Trailer type" value={form.trailerType ? TRAILER_TYPE_LABELS[form.trailerType] : '—'} />
        <SummaryRow label="Destination" value={form.destination || '—'} />
        <SummaryRow label="Declared qty" value={form.declaredQty ? `${form.declaredQty} × ${UNIT_TYPE_LABELS[form.unitType]}` : '—'} />
        {form.type === OrderType.CROSS_DOCK && (
          <SummaryRow
            label="Services"
            value={form.services.length > 0 ? form.services.map((s) => SERVICE_TYPE_LABELS[s]).join(', ') : '—'}
          />
        )}
        <SummaryRow label="Comment" value={form.comment || '—'} />
      </div>

      {form.type === OrderType.CONSOLIDATION && (
        <div className="rounded-[10px] border border-fc-border bg-white p-4 sm:p-5">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-fc-muted">
            Sub-orders ({form.subOrders.length})
          </h2>
          <div className="flex flex-col gap-2">
            {form.subOrders.map((row, index) => (
              <div
                key={row.localId}
                className="flex flex-col items-start gap-1 rounded-md bg-fc-bg px-3 py-2 text-[13px] sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-semibold text-fc-blue-dark">
                  {orderNumberForPreview}-{index + 1}
                </span>
                <span className="text-fc-muted">{row.refN || '—'}</span>
                <span className="font-semibold text-fc-ink">{row.palletQty || '0'} pallets</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {submitError && (
        <div className="rounded-md bg-fc-badge-alert-bg px-3 py-2 text-[12px] font-medium text-fc-badge-alert-text">
          {submitError}
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-fc-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack}>
          ← Back
        </Button>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button type="button" variant="secondary" onClick={secondaryAction.onClick} disabled={secondaryAction.disabled}>
            {secondaryAction.label}
          </Button>
          <Button type="button" variant="primary" onClick={primaryAction.onClick} disabled={primaryAction.disabled}>
            {primaryAction.label}
          </Button>
        </div>
      </div>
    </div>
  );
}
