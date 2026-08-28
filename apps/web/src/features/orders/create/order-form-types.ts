import type { OrderType, ServiceType, TrailerType, UnitType } from '@freitty/contracts';

export type CarrierMode = 'CARRIER' | 'SELF_PICKUP';

export interface SubOrderRow {
  /** Client-only id for React keys / row removal — never sent to the API. */
  localId: string;
  refN: string;
  palletQty: string;
}

/**
 * Every numeric value is kept as a raw string while the user is typing so the
 * inputs stay controlled and empty; `order-form-state.ts` parses and validates
 * on demand via the shared zod schema.
 */
export interface OrderFormState {
  type: OrderType | null;
  hubCode: string;
  refN: string;
  scheduledAt: string;
  carrierMode: CarrierMode;
  carrierId: string;
  driverName: string;
  trailerType: TrailerType | '';
  destination: string;
  declaredQty: string;
  unitType: UnitType;
  services: ServiceType[];
  comment: string;
  subOrders: SubOrderRow[];
}

export type WizardStep = 1 | 2 | 3;

export type FormErrors = Record<string, string>;
