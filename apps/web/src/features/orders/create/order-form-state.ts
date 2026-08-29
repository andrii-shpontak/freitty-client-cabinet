import {
  OrderType,
  UnitType,
  createOrderInputSchema,
  type CarrierDto,
  type CreateOrderInput,
  type OrderDetailDto,
} from '@freitty/contracts';
import type { CarrierMode, FormErrors, OrderFormState, SubOrderRow } from './order-form-types';

let localIdCounter = 0;
export function nextLocalId(): string {
  localIdCounter += 1;
  return `row-${localIdCounter}`;
}

export function emptySubOrderRow(): SubOrderRow {
  return { localId: nextLocalId(), refN: '', palletQty: '' };
}

export function createEmptyFormState(): OrderFormState {
  return {
    type: null,
    hubCode: '',
    refN: '',
    scheduledAt: '',
    carrierMode: 'CARRIER',
    carrierId: '',
    driverName: '',
    trailerType: '',
    destination: '',
    declaredQty: '',
    unitType: UnitType.STANDARD,
    services: [],
    comment: '',
    subOrders: [emptySubOrderRow()],
  };
}

/** `<input type="datetime-local">` <-> ISO 8601 (`z.iso.datetime({ offset: true })`). */
export function isoToDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function datetimeLocalToIso(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

function parseNumber(value: string): number {
  const trimmed = value.trim();
  return trimmed === '' ? Number.NaN : Number(trimmed);
}

/**
 * Builds the raw `CreateOrderInput` candidate straight from form state. Passed
 * through `createOrderInputSchema` (never hand-validated) by `validateForm`.
 * Used for both `POST /orders` (create/draft) and `PATCH /orders/:number`
 * (draft edit); the schema waives its completeness rules when `asDraft` is set,
 * so one shape covers both without a parallel draft-only schema.
 */
export function buildCreateOrderPayload(form: OrderFormState, asDraft: boolean): unknown {
  return {
    type: form.type ?? undefined,
    hubCode: form.hubCode,
    refN: form.refN.trim() || undefined,
    scheduledAt: datetimeLocalToIso(form.scheduledAt),
    carrierId: form.carrierMode === 'CARRIER' && form.carrierId ? form.carrierId : undefined,
    driverName: form.carrierMode === 'SELF_PICKUP' && form.driverName.trim() ? form.driverName.trim() : undefined,
    selfPickup: form.carrierMode === 'SELF_PICKUP' ? true : undefined,
    trailerType: form.trailerType || undefined,
    destination: form.destination.trim() || undefined,
    declaredQty: parseNumber(form.declaredQty),
    unitType: form.unitType,
    services: form.type === OrderType.CROSS_DOCK ? form.services : [],
    comment: form.comment.trim() || undefined,
    asDraft,
    subOrders:
      form.type === OrderType.CONSOLIDATION
        ? form.subOrders.map((row) => ({ refN: row.refN.trim(), palletQty: parseNumber(row.palletQty) }))
        : undefined,
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: FormErrors;
  data: CreateOrderInput | null;
}

/** The single validation path for this feature — always through the shared zod schema. */
export function validateForm(form: OrderFormState, asDraft: boolean): ValidationResult {
  const payload = buildCreateOrderPayload(form, asDraft);
  const result = createOrderInputSchema.safeParse(payload);

  if (result.success) {
    return { valid: true, errors: {}, data: result.data };
  }

  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.');
    if (!errors[key]) errors[key] = issue.message;
  }
  return { valid: false, errors, data: null };
}

/**
 * Rehydrates the wizard from an existing draft's `OrderDetailDto`. `carrierLabel`
 * is a display string, not an id — resolved back to `carrierId` by matching the
 * fetched carrier list. `comment` has no read-side counterpart on `OrderDetailDto`,
 * so it cannot be recovered and starts blank.
 */
export function draftToFormState(order: OrderDetailDto, carriers: CarrierDto[]): OrderFormState {
  const matchedCarrier = carriers.find((c) => c.name === order.carrierLabel);
  const carrierMode: CarrierMode = matchedCarrier ? 'CARRIER' : 'SELF_PICKUP';

  return {
    type: order.type,
    hubCode: order.hubCode,
    refN: order.refN ?? '',
    scheduledAt: isoToDatetimeLocal(order.scheduledAt),
    carrierMode,
    carrierId: matchedCarrier?.id ?? '',
    driverName: matchedCarrier ? '' : (order.carrierLabel === '—' ? '' : order.carrierLabel),
    trailerType: order.trailerType ?? '',
    destination: order.destination ?? '',
    declaredQty: order.declaredQty ? String(order.declaredQty) : '',
    unitType: order.unitType,
    services: order.services,
    comment: '',
    subOrders:
      order.subOrders.length > 0
        ? order.subOrders.map((sub) => ({ localId: nextLocalId(), refN: sub.refN, palletQty: String(sub.palletQty) }))
        : [emptySubOrderRow()],
  };
}
