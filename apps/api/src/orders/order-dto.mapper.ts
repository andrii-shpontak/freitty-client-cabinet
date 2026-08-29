import type { Carrier, Comment, Hub, Order, OrderEvent, SubOrder, User } from '@prisma/client';
import {
  OrderStatus,
  UnitType,
  type CommentDto,
  type OrderDetailDto,
  type OrderListItemDto,
  type OrderTimelineEntryDto,
  type SharedOrderDto,
  type SubOrderDto,
  type TrailerType,
} from '@freitty/contracts';

// Fixed UI step labels shown on every order's detail page: the wire statuses
// (IN_PROGRESS/CONSOLIDATED/IN_TRANSIT/DECONSOLIDATED) collapse into a single
// "In Progress" step, mirroring the badge grouping in spec §2.
const STATUS_FLOW = ['Draft', 'Ready', 'In Progress', 'Closed'] as const;

const TRAILER_LABELS: Record<TrailerType, string> = {
  VAN_53: "53' Van",
  REEFER_53: "53' Reefer",
  FLATBED: 'Flatbed',
  CONTAINER_40: "40' Container",
};

function unitLabel(unit: UnitType): string {
  return unit === UnitType.XL ? 'XL' : 'Std';
}

/** Derived UI label; see spec §4's order table for the exact strings this reproduces. */
function formatQtyLabel(order: Order): string {
  if (order.status === OrderStatus.DRAFT && order.declaredQty === 0) return '—';

  if (order.actualQty != null && order.actualQty !== order.declaredQty) {
    return `decl ${order.declaredQty} / act ${order.actualQty}`;
  }

  const breakdown = order.declaredUnitBreakdown as Record<string, number> | null;
  if (breakdown) {
    const parts = Object.entries(breakdown)
      .filter(([, qty]) => qty > 0)
      .map(([unit, qty]) => `${qty} ${unitLabel(unit as UnitType)}`);
    if (parts.length > 0) return parts.join(' + ');
  }

  return `${order.declaredQty} ${unitLabel(order.unitType)}`;
}

function carrierLabelOf(order: Order, carrier: Carrier | null): string {
  if (order.driverName) return `Driver ${order.driverName}`;
  if (order.selfPickup) return 'Self pickup';
  if (carrier) return carrier.name;
  return '—';
}

function trailerSummaryOf(order: Order): string | null {
  return order.trailerType ? TRAILER_LABELS[order.trailerType] : null;
}

function nextActionDueLabelOf(order: Order): string | null {
  if (!order.nextActionDueAt) return null;
  const formatted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(order.nextActionDueAt);
  return `Due ${formatted}`;
}

export function toSubOrderDto(subOrder: SubOrder): SubOrderDto {
  return {
    code: subOrder.code,
    refN: subOrder.refN,
    palletQty: subOrder.palletQty,
    flags: subOrder.flags,
  };
}

interface ListMappingInput {
  order: Order;
  hub: Hub;
  carrier: Carrier | null;
  createdBy: User;
  subOrders: SubOrder[];
  commentCount: number;
  photoCount: number;
}

export function toOrderListItemDto(input: ListMappingInput): OrderListItemDto {
  const { order, hub, carrier, createdBy, subOrders, commentCount, photoCount } = input;
  return {
    number: order.number,
    type: order.type,
    status: order.status,
    flags: order.flags,
    refN: order.refN ?? null,
    subOrders: subOrders.map(toSubOrderDto),
    subOrderCount: subOrders.length,
    services: order.services,
    hubCode: hub.code,
    hubName: hub.name,
    scheduledAt: order.scheduledAt.toISOString(),
    qtyLabel: formatQtyLabel(order),
    declaredQty: order.declaredQty,
    actualQty: order.actualQty ?? null,
    carrierLabel: carrierLabelOf(order, carrier),
    destination: order.destination ?? null,
    createdBy: { shortCode: createdBy.shortCode, name: createdBy.name, role: createdBy.role },
    nextAction: order.nextAction ?? null,
    nextActionDueLabel: nextActionDueLabelOf(order),
    trailerSummary: trailerSummaryOf(order),
    isDraft: order.status === OrderStatus.DRAFT,
    counts: { comments: commentCount, photos: photoCount },
  };
}

interface DetailMappingInput extends ListMappingInput {
  assignedTo: User | null;
  operations: Array<{
    id: string;
    kind: string;
    trailer: string | null;
    qty: number;
    unitType: UnitType;
    appliedAt: Date;
    billable: boolean;
    commentCount: number;
    photoCount: number;
  }>;
  supplies: Array<{
    id: string;
    sku: string;
    category: string;
    qty: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
  photos: Array<{ id: string; url: string; label: string }>;
}

export function toOrderDetailDto(input: DetailMappingInput): OrderDetailDto {
  const { order, operations, supplies, photos } = input;
  const listItem = toOrderListItemDto(input);
  const supplySubtotalCents = supplies.reduce((sum, supply) => sum + supply.lineTotalCents, 0);

  return {
    ...listItem,
    customerName: order.customerName ?? null,
    unitType: order.unitType,
    trailerType: order.trailerType ?? null,
    carrierPhone: input.carrier?.phone ?? null,
    truckNumber: order.truckNumber ?? null,
    trailerNumber: order.trailerNumber ?? null,
    dock: order.dock ?? null,
    assignedTo: input.assignedTo ? { shortCode: input.assignedTo.shortCode, name: input.assignedTo.name } : null,
    statusFlow: [...STATUS_FLOW],
    // The meta grid's "Deltas detected" counts anomaly flags on the order, not the numeric
    // declared-vs-actual difference — that one is exposed separately as `actual.delta`.
    deltaCount: order.flags.length,
    warehouseNote: order.warehouseNote ?? null,
    expected: { qty: order.declaredQty, unitLabel: unitLabel(order.unitType) },
    actual:
      order.actualQty != null ? { qty: order.actualQty, delta: order.actualQty - order.declaredQty } : null,
    operations: operations.map((op) => ({
      id: op.id,
      kind: op.kind as OrderDetailDto['operations'][number]['kind'],
      trailer: op.trailer ?? null,
      qty: op.qty,
      unitLabel: unitLabel(op.unitType),
      appliedAt: op.appliedAt.toISOString(),
      billable: op.billable,
      commentCount: op.commentCount,
      photoCount: op.photoCount,
    })),
    supplies: supplies.map((supply) => ({
      id: supply.id,
      sku: supply.sku,
      category: supply.category as OrderDetailDto['supplies'][number]['category'],
      qty: supply.qty,
      unitPriceCents: supply.unitPriceCents,
      lineTotalCents: supply.lineTotalCents,
    })),
    supplySubtotalCents,
    photos: photos.map((photo) => ({ id: photo.id, url: photo.url, label: photo.label })),
    totals: { supplySubtotalCents, totalCents: order.totalCents },
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    invoiceNumber: order.invoiceNumber ?? null,
  };
}

interface SharedMappingInput {
  order: Order;
  hub: Hub;
  carrier: Carrier | null;
  subOrders: SubOrder[];
}

/** Share-link projection: shipment identity only — no money, no people, no internal notes. */
export function toSharedOrderDto(input: SharedMappingInput): SharedOrderDto {
  const { order, hub, carrier, subOrders } = input;
  return {
    number: order.number,
    type: order.type,
    status: order.status,
    refN: order.refN ?? null,
    hubName: hub.name,
    scheduledAt: order.scheduledAt.toISOString(),
    qtyLabel: formatQtyLabel(order),
    destination: order.destination ?? null,
    carrierLabel: carrierLabelOf(order, carrier),
    trailerSummary: trailerSummaryOf(order),
    subOrders: subOrders.map(toSubOrderDto),
  };
}

export function toCommentDto(comment: Comment, author: User): CommentDto {
  return {
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    author: { shortCode: author.shortCode, name: author.name, avatarUrl: author.avatarUrl ?? null },
  };
}

export function toOrderTimelineEntryDto(event: OrderEvent, actor: User | null): OrderTimelineEntryDto {
  return {
    id: event.id,
    kind: event.kind,
    label: event.label,
    occurredAt: event.occurredAt.toISOString(),
    actor: actor ? { shortCode: actor.shortCode, name: actor.name } : null,
  };
}
