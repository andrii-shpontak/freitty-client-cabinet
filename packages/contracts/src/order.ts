import { z } from 'zod';
import {
  orderTypeSchema,
  orderStatusSchema,
  orderFlagSchema,
  operationKindSchema,
  unitTypeSchema,
  trailerTypeSchema,
  serviceTypeSchema,
  supplyCategorySchema,
  orderEventKindSchema,
  userRoleSchema,
} from './enums.js';

// Wire datetimes are ISO 8601; offset:true accepts both `Z` and `+HH:MM` forms.
const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const orderTabSchema = z.enum(['all', 'crossDock', 'consolidation', 'alerts', 'drafts']);
export type OrderTab = z.infer<typeof orderTabSchema>;

export const hubFilterSchema = z.enum(['ALL', 'MARKHAM', 'TORONTO']);
export type HubFilter = z.infer<typeof hubFilterSchema>;

export const dateRangeFilterSchema = z.enum(['ALL_TIME', 'LAST_30_DAYS', 'TODAY', 'THIS_WEEK']);
export type DateRangeFilter = z.infer<typeof dateRangeFilterSchema>;

export const statusFilterSchema = z.enum(['ANY', 'NEW', 'IN_PROGRESS']);
export type StatusFilter = z.infer<typeof statusFilterSchema>;

export const subOrderDtoSchema = z.object({
  code: z.string(),
  refN: z.string(),
  palletQty: z.number(),
  flags: z.array(orderFlagSchema),
});
export type SubOrderDto = z.infer<typeof subOrderDtoSchema>;

const orderPersonSchema = z.object({
  shortCode: z.string(),
  name: z.string(),
  role: userRoleSchema,
});

export const orderListItemDtoSchema = z.object({
  number: z.string(),
  type: orderTypeSchema,
  status: orderStatusSchema,
  flags: z.array(orderFlagSchema),
  refN: z.string().nullable(),
  subOrders: z.array(subOrderDtoSchema),
  subOrderCount: z.number(),
  services: z.array(serviceTypeSchema),
  hubCode: z.string(),
  hubName: z.string(),
  scheduledAt: isoDateTimeSchema,
  qtyLabel: z.string(),
  declaredQty: z.number(),
  actualQty: z.number().nullable(),
  carrierLabel: z.string(),
  destination: z.string().nullable(),
  createdBy: orderPersonSchema,
  nextAction: z.string().nullable(),
  nextActionDueLabel: z.string().nullable(),
  trailerSummary: z.string().nullable(),
  isDraft: z.boolean(),
  counts: z.object({
    comments: z.number(),
    photos: z.number(),
  }),
});
export type OrderListItemDto = z.infer<typeof orderListItemDtoSchema>;

export const operationDtoSchema = z.object({
  id: z.string(),
  kind: operationKindSchema,
  trailer: z.string().nullable(),
  qty: z.number(),
  unitLabel: z.string(),
  appliedAt: isoDateTimeSchema,
  billable: z.boolean(),
  commentCount: z.number(),
  photoCount: z.number(),
});
export type OperationDto = z.infer<typeof operationDtoSchema>;

export const supplyDtoSchema = z.object({
  id: z.string(),
  sku: z.string(),
  category: supplyCategorySchema,
  qty: z.number(),
  unitPriceCents: z.number(),
  lineTotalCents: z.number(),
});
export type SupplyDto = z.infer<typeof supplyDtoSchema>;

// Fields the Prisma model marks optional (trailerType?, dock?, truckNumber?, ...) are
// nullable here even though §5's inline listing omits the `|null` marker for them.
export const orderDetailDtoSchema = orderListItemDtoSchema.extend({
  customerName: z.string().nullable(),
  unitType: unitTypeSchema,
  trailerType: trailerTypeSchema.nullable(),
  carrierPhone: z.string().nullable(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  dock: z.string().nullable(),
  assignedTo: z.object({ shortCode: z.string(), name: z.string() }).nullable(),
  statusFlow: z.array(z.string()),
  deltaCount: z.number(),
  warehouseNote: z.string().nullable(),
  expected: z.object({
    qty: z.number(),
    unitLabel: z.string(),
  }),
  actual: z
    .object({
      qty: z.number(),
      delta: z.number(),
    })
    .nullable(),
  operations: z.array(operationDtoSchema),
  supplies: z.array(supplyDtoSchema),
  supplySubtotalCents: z.number(),
  photos: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      label: z.string(),
    }),
  ),
  totals: z.object({
    supplySubtotalCents: z.number(),
    totalCents: z.number(),
  }),
  paidAt: isoDateTimeSchema.nullable(),
  invoiceNumber: z.string().nullable(),
});
export type OrderDetailDto = z.infer<typeof orderDetailDtoSchema>;

export const orderTimelineEntryDtoSchema = z.object({
  id: z.string(),
  kind: orderEventKindSchema,
  label: z.string(),
  occurredAt: isoDateTimeSchema,
  actor: z.object({ shortCode: z.string(), name: z.string() }).nullable(),
});
export type OrderTimelineEntryDto = z.infer<typeof orderTimelineEntryDtoSchema>;

const createOrderInputShape = z.object({
  type: orderTypeSchema,
  hubCode: z.string(),
  refN: z.string().optional(),
  scheduledAt: isoDateTimeSchema,
  carrierId: z.string().optional(),
  driverName: z.string().optional(),
  selfPickup: z.boolean().optional(),
  trailerType: trailerTypeSchema.optional(),
  destination: z.string().optional(),
  declaredQty: z.number().int().positive(),
  unitType: unitTypeSchema,
  services: z.array(serviceTypeSchema),
  comment: z.string().optional(),
  asDraft: z.boolean().optional(),
  subOrders: z
    .array(
      z.object({
        refN: z.string(),
        palletQty: z.number().int().positive(),
      }),
    )
    .optional(),
});

export const createOrderInputSchema = createOrderInputShape.superRefine((data, ctx) => {
  // A draft is incomplete by definition — the seeded DRAFT-003 fixture has neither a
  // Ref N nor sub-orders — so completeness is only enforced on a real submission.
  if (data.asDraft) {
    return;
  }
  if (data.type === 'CONSOLIDATION' && (!data.subOrders || data.subOrders.length === 0)) {
    ctx.addIssue({
      code: 'custom',
      path: ['subOrders'],
      message: 'CONSOLIDATION orders require at least one sub-order',
    });
  }
  if (data.type === 'CROSS_DOCK' && !data.refN) {
    ctx.addIssue({
      code: 'custom',
      path: ['refN'],
      message: 'CROSS_DOCK orders require refN',
    });
  }
});
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export const updateOrderInputSchema = createOrderInputShape.partial();
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;

export const orderListQuerySchema = z.object({
  tab: orderTabSchema
    .default('all')
    .describe(
      'List bucket. Drafts, alert-flagged orders and the two types partition the set exactly once.',
    ),
  hub: hubFilterSchema.default('ALL').describe('Restrict to one hub; ALL applies no hub filter.'),
  dateRange: dateRangeFilterSchema
    .default('ALL_TIME')
    .describe(
      'Window over scheduledAt. LAST_30_DAYS has no upper bound, so upcoming shipments still appear.',
    ),
  status: statusFilterSchema
    .default('ANY')
    .describe(
      'Coarse status filter: NEW is READY, IN_PROGRESS covers the four in-flight statuses.',
    ),
  q: z
    .string()
    .optional()
    .describe('Case-insensitive substring match on order number, Ref N and sub-order Ref N.'),
  page: z.coerce.number().int().positive().default(1).describe('1-based page number.'),
  limit: z.coerce.number().int().positive().default(6).describe('Orders per page.'),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

export const tabCountsSchema = z.object({
  all: z.number(),
  crossDock: z.number(),
  consolidation: z.number(),
  alerts: z.number(),
  drafts: z.number(),
});
export type TabCounts = z.infer<typeof tabCountsSchema>;

export const orderListResponseSchema = z.object({
  items: z.array(orderListItemDtoSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
  tabCounts: tabCountsSchema,
});
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;

export const commentAuthorSchema = z.object({
  shortCode: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
});

export const commentDtoSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: isoDateTimeSchema,
  author: commentAuthorSchema,
});
export type CommentDto = z.infer<typeof commentDtoSchema>;

export const createCommentInputSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});
export type CreateCommentInput = z.infer<typeof createCommentInputSchema>;

export const createOperationInputSchema = z.object({
  kind: operationKindSchema,
  trailer: z.string().trim().min(1).max(40).optional(),
  qty: z.number().int().positive(),
  unitType: unitTypeSchema,
  appliedAt: isoDateTimeSchema.optional(),
  billable: z.boolean().optional(),
});
export type CreateOperationInput = z.infer<typeof createOperationInputSchema>;

export const createSupplyInputSchema = z.object({
  sku: z.string().trim().min(1).max(60),
  category: supplyCategorySchema,
  qty: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
});
export type CreateSupplyInput = z.infer<typeof createSupplyInputSchema>;

export const updateOrderStatusInputSchema = z.object({
  status: orderStatusSchema,
});
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;

/**
 * The board reuses the list's filter set so a hub/date/status/search choice narrows
 * both views identically. `page`/`limit` are omitted on purpose: the board pages per
 * column, not per response.
 */
export const pipelineQuerySchema = orderListQuerySchema.pick({
  tab: true,
  hub: true,
  dateRange: true,
  status: true,
  q: true,
});
export type PipelineQuery = z.infer<typeof pipelineQuerySchema>;

export const pipelineColumnDtoSchema = z.object({
  status: orderStatusSchema,
  label: z.string(),
  total: z.number(),
  orders: z.array(orderListItemDtoSchema),
});
export type PipelineColumnDto = z.infer<typeof pipelineColumnDtoSchema>;

export const pipelineResponseSchema = z.object({
  columns: z.array(pipelineColumnDtoSchema),
});
export type PipelineResponse = z.infer<typeof pipelineResponseSchema>;

export const shareLinkDtoSchema = z.object({
  url: z.string(),
  expiresAt: isoDateTimeSchema,
  // Inline SVG markup so the client can render the code without a QR library.
  qrSvg: z.string(),
});
export type ShareLinkDto = z.infer<typeof shareLinkDtoSchema>;

// What an unauthenticated holder of a share link is allowed to see: enough to
// identify the shipment, nothing about money, people or internal notes.
export const sharedOrderDtoSchema = z.object({
  number: z.string(),
  type: orderTypeSchema,
  status: orderStatusSchema,
  refN: z.string().nullable(),
  hubName: z.string(),
  scheduledAt: isoDateTimeSchema,
  qtyLabel: z.string(),
  destination: z.string().nullable(),
  carrierLabel: z.string(),
  trailerSummary: z.string().nullable(),
  subOrders: z.array(subOrderDtoSchema),
});
export type SharedOrderDto = z.infer<typeof sharedOrderDtoSchema>;
