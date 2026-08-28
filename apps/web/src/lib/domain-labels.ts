import type { OperationKind, ServiceType, SupplyCategory, TrailerType, UnitType } from '@freitty/contracts';

// One canonical spelling per domain enum. These labels were previously repeated across
// the dashboard, list, detail and create features, which had already drifted — the
// trailer types read "Van 53'" in the wizard and "Van · 53ft" everywhere else.
// The mockup's spelling wins.

export const SERVICE_LABELS: Record<ServiceType, string> = {
  TRANSLOAD: 'Transload',
  RESTOCK_AND_REWORK: 'Restock & Rework',
  STORAGE: 'Storage',
  PICKUP: 'Pickup',
};

export const TRAILER_TYPE_LABELS: Record<TrailerType, string> = {
  VAN_53: 'Van · 53ft',
  REEFER_53: 'Reefer · 53ft',
  FLATBED: 'Flatbed',
  CONTAINER_40: 'Container · 40ft',
};

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  STANDARD: 'Standard (48×40)',
  XL: 'XL',
};

export const OPERATION_KIND_LABELS: Record<OperationKind, string> = {
  UNLOADING: 'Unloading',
  DISPOSAL: 'Disposal',
  RESTACK: 'Restack',
  LOADING: 'Loading',
};

export const SUPPLY_CATEGORY_LABELS: Record<SupplyCategory, string> = {
  SECUREMENT: 'Securement',
  EDGE_PROTECT: 'Edge protect',
  WRAP: 'Wrap',
};
