import {
  OrderType,
  SERVICE_TYPES,
  TRAILER_TYPES,
  UNIT_TYPES,
  type CarrierDto,
  type HubDto,
  type ServiceType,
} from '@freitty/contracts';
import { Button } from '../../../../components/ui/button';
import { Chip } from '../../../../components/ui/chip';
import { SERVICE_TYPE_LABELS, TRAILER_TYPE_LABELS, UNIT_TYPE_LABELS } from '../order-form-labels';
import type { FormErrors, OrderFormState } from '../order-form-types';
import { FormField, INPUT_CLASS } from './form-field';
import { SubOrdersField } from './sub-orders-field';

export interface OrderFormStepProps {
  form: OrderFormState;
  onChange: (patch: Partial<OrderFormState>) => void;
  errors: FormErrors;
  hubs: HubDto[];
  carriers: CarrierDto[];
  orderNumberForPreview: string;
  canGoBack: boolean;
  onBack: () => void;
  onNext: () => void;
}

const SECTION_TITLE_CLASS = 'mb-3 text-xs font-bold uppercase tracking-wide text-fc-muted';

export function OrderFormStep({
  form,
  onChange,
  errors,
  hubs,
  carriers,
  orderNumberForPreview,
  canGoBack,
  onBack,
  onNext,
}: OrderFormStepProps) {
  const toggleService = (service: ServiceType) => {
    const services = form.services.includes(service)
      ? form.services.filter((s) => s !== service)
      : [...form.services, service];
    onChange({ services });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
      className="flex flex-col gap-8 p-4 sm:p-6"
    >
      <section>
        <h2 className={SECTION_TITLE_CLASS}>Order details</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Hub" htmlFor="hub" error={errors.hubCode} required>
            <select
              id="hub"
              required
              value={form.hubCode}
              onChange={(e) => onChange({ hubCode: e.target.value })}
              className={INPUT_CLASS(!!errors.hubCode)}
            >
              <option value="" disabled>
                Select hub
              </option>
              {hubs.map((hub) => (
                <option key={hub.code} value={hub.code}>
                  {hub.name} ({hub.province})
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Ref N" htmlFor="refN" error={errors.refN} required={form.type === OrderType.CROSS_DOCK}>
            <input
              id="refN"
              value={form.refN}
              onChange={(e) => onChange({ refN: e.target.value })}
              placeholder="REF-1001"
              className={INPUT_CLASS(!!errors.refN)}
            />
          </FormField>

          <FormField label="Scheduled date" htmlFor="scheduledAt" error={errors.scheduledAt} required>
            <input
              id="scheduledAt"
              type="datetime-local"
              required
              value={form.scheduledAt}
              onChange={(e) => onChange({ scheduledAt: e.target.value })}
              className={INPUT_CLASS(!!errors.scheduledAt)}
            />
          </FormField>

          <FormField label="Trailer type" htmlFor="trailerType" error={errors.trailerType}>
            <select
              id="trailerType"
              value={form.trailerType}
              onChange={(e) => onChange({ trailerType: e.target.value as OrderFormState['trailerType'] })}
              className={INPUT_CLASS(!!errors.trailerType)}
            >
              <option value="">Not specified</option>
              {TRAILER_TYPES.map((trailer) => (
                <option key={trailer} value={trailer}>
                  {TRAILER_TYPE_LABELS[trailer]}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Destination" htmlFor="destination" error={errors.destination}>
            <input
              id="destination"
              value={form.destination}
              onChange={(e) => onChange({ destination: e.target.value })}
              placeholder="Toronto, ON"
              className={INPUT_CLASS(!!errors.destination)}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Declared qty" htmlFor="declaredQty" error={errors.declaredQty} required>
              <input
                id="declaredQty"
                type="number"
                min={1}
                step={1}
                required
                value={form.declaredQty}
                onChange={(e) => onChange({ declaredQty: e.target.value })}
                className={INPUT_CLASS(!!errors.declaredQty)}
              />
            </FormField>
            <FormField label="Unit type" htmlFor="unitType" error={errors.unitType} required>
              <select
                id="unitType"
                required
                value={form.unitType}
                onChange={(e) => onChange({ unitType: e.target.value as OrderFormState['unitType'] })}
                className={INPUT_CLASS(!!errors.unitType)}
              >
                {UNIT_TYPES.map((unit) => (
                  <option key={unit} value={unit}>
                    {UNIT_TYPE_LABELS[unit]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </div>
      </section>

      <section>
        <h2 className={SECTION_TITLE_CLASS}>Carrier</h2>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Chip type="button" active={form.carrierMode === 'CARRIER'} onClick={() => onChange({ carrierMode: 'CARRIER' })}>
              Carrier
            </Chip>
            <Chip
              type="button"
              active={form.carrierMode === 'SELF_PICKUP'}
              onClick={() => onChange({ carrierMode: 'SELF_PICKUP' })}
            >
              Self pickup
            </Chip>
          </div>

          {form.carrierMode === 'CARRIER' ? (
            <FormField label="Carrier" htmlFor="carrierId" error={errors.carrierId} className="max-w-sm">
              <select
                id="carrierId"
                value={form.carrierId}
                onChange={(e) => onChange({ carrierId: e.target.value })}
                className={INPUT_CLASS(!!errors.carrierId)}
              >
                <option value="">Select carrier</option>
                {carriers.map((carrier) => (
                  <option key={carrier.id} value={carrier.id}>
                    {carrier.name}
                    {carrier.phone ? ` · ${carrier.phone}` : ''}
                  </option>
                ))}
              </select>
            </FormField>
          ) : (
            <FormField label="Driver name" htmlFor="driverName" error={errors.driverName} className="max-w-sm">
              <input
                id="driverName"
                value={form.driverName}
                onChange={(e) => onChange({ driverName: e.target.value })}
                placeholder="Driver full name"
                className={INPUT_CLASS(!!errors.driverName)}
              />
            </FormField>
          )}
        </div>
      </section>

      {form.type === OrderType.CROSS_DOCK && (
        <section>
          <h2 className={SECTION_TITLE_CLASS}>Services</h2>
          <div className="flex flex-wrap gap-2">
            {SERVICE_TYPES.map((service) => (
              <Chip key={service} type="button" active={form.services.includes(service)} onClick={() => toggleService(service)}>
                {SERVICE_TYPE_LABELS[service]}
              </Chip>
            ))}
          </div>
        </section>
      )}

      {form.type === OrderType.CONSOLIDATION && (
        <section>
          <h2 className={SECTION_TITLE_CLASS}>Sub-orders</h2>
          <SubOrdersField
            rows={form.subOrders}
            onChange={(subOrders) => onChange({ subOrders })}
            errors={errors}
            orderNumberForPreview={orderNumberForPreview}
          />
        </section>
      )}

      <section>
        <h2 className={SECTION_TITLE_CLASS}>Comment</h2>
        <FormField label="Warehouse comment" htmlFor="comment" error={errors.comment}>
          <textarea
            id="comment"
            rows={3}
            value={form.comment}
            onChange={(e) => onChange({ comment: e.target.value })}
            placeholder="Anything the warehouse should know…"
            className={INPUT_CLASS(!!errors.comment)}
          />
        </FormField>
      </section>

      <div className="flex flex-col gap-3 border-t border-fc-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        {canGoBack ? (
          <Button type="button" variant="ghost" onClick={onBack}>
            ← Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary">
          Next →
        </Button>
      </div>
    </form>
  );
}
