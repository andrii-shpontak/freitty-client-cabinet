import { z } from 'zod';

/**
 * Each enum also exports a same-named object of members (`OrderStatus.DRAFT`), read off the
 * schema rather than written out so it cannot drift. Unlike a TypeScript enum it adds no
 * third type: the type stays the string union that Prisma and the wire format already speak.
 */
export const USER_ROLES = ['ADMIN', 'DISPATCHER'] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;
export const UserRole = userRoleSchema.enum;

export const ORDER_TYPES = ['CROSS_DOCK', 'CONSOLIDATION'] as const;
export const orderTypeSchema = z.enum(ORDER_TYPES);
export type OrderType = z.infer<typeof orderTypeSchema>;
export const OrderType = orderTypeSchema.enum;

export const ORDER_STATUSES = [
  'DRAFT',
  'READY',
  'IN_PROGRESS',
  'CONSOLIDATED',
  'IN_TRANSIT',
  'DECONSOLIDATED',
  'CLOSED',
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export const OrderStatus = orderStatusSchema.enum;

export const ORDER_FLAGS = ['MISSING_PHOTO', 'QTY_DELTA', 'AWAITING_ACTION'] as const;
export const orderFlagSchema = z.enum(ORDER_FLAGS);
export type OrderFlag = z.infer<typeof orderFlagSchema>;
export const OrderFlag = orderFlagSchema.enum;

export const OPERATION_KINDS = ['UNLOADING', 'DISPOSAL', 'RESTACK', 'LOADING'] as const;
export const operationKindSchema = z.enum(OPERATION_KINDS);
export type OperationKind = z.infer<typeof operationKindSchema>;
export const OperationKind = operationKindSchema.enum;

// Standard = 48x40
export const UNIT_TYPES = ['STANDARD', 'XL'] as const;
export const unitTypeSchema = z.enum(UNIT_TYPES);
export type UnitType = z.infer<typeof unitTypeSchema>;
export const UnitType = unitTypeSchema.enum;

export const TRAILER_TYPES = ['VAN_53', 'REEFER_53', 'FLATBED', 'CONTAINER_40'] as const;
export const trailerTypeSchema = z.enum(TRAILER_TYPES);
export type TrailerType = z.infer<typeof trailerTypeSchema>;
export const TrailerType = trailerTypeSchema.enum;

export const SERVICE_TYPES = ['TRANSLOAD', 'RESTOCK_AND_REWORK', 'STORAGE', 'PICKUP'] as const;
export const serviceTypeSchema = z.enum(SERVICE_TYPES);
export type ServiceType = z.infer<typeof serviceTypeSchema>;
export const ServiceType = serviceTypeSchema.enum;

export const SUPPLY_CATEGORIES = ['SECUREMENT', 'EDGE_PROTECT', 'WRAP'] as const;
export const supplyCategorySchema = z.enum(SUPPLY_CATEGORIES);
export type SupplyCategory = z.infer<typeof supplyCategorySchema>;
export const SupplyCategory = supplyCategorySchema.enum;

export const ORDER_EVENT_KINDS = [
  'CREATED',
  'SUBMITTED',
  'STATUS_CHANGED',
  'OPERATION_ADDED',
  'PHOTO_ADDED',
  'PAID',
  'NOTE_ADDED',
] as const;
export const orderEventKindSchema = z.enum(ORDER_EVENT_KINDS);
export type OrderEventKind = z.infer<typeof orderEventKindSchema>;
export const OrderEventKind = orderEventKindSchema.enum;
