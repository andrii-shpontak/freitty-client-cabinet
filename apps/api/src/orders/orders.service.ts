import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Prisma } from '@prisma/client';
import {
  ORDER_STATUSES,
  OrderEventKind,
  OrderStatus,
  OrderType,
  type CommentDto,
  type CreateCommentInput,
  type CreateOperationInput,
  type CreateOrderInput,
  type CreateSupplyInput,
  type OrderDetailDto,
  type OrderListItemDto,
  type OrderListQuery,
  type OrderTimelineEntryDto,
  type PipelineQuery,
  type PipelineResponse,
  type ShareLinkDto,
  type SharedOrderDto,
  type TabCounts,
  type UpdateOrderInput,
  type UpdateOrderStatusInput,
} from '@freitty/contracts';
import QRCode from 'qrcode';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { buildBolPdf } from './order-bol-pdf';
import { buildCommonWhere, buildListWhere, computeTabCounts } from './order-filters';
import {
  toCommentDto,
  toOrderDetailDto,
  toOrderListItemDto,
  toOrderTimelineEntryDto,
  toSharedOrderDto,
} from './order-dto.mapper';
import { nextDraftNumber, nextOrderNumber } from './order-number';
import { SHARE_TOKEN_TTL_SECONDS, signShareToken, verifyShareToken } from './order-share-token';
import { canRoleTransition, checkTransition, statusLabel } from './order-status-flow';

const listInclude = {
  hub: true,
  carrier: true,
  createdBy: true,
  subOrders: { orderBy: { sortIndex: 'asc' as const } },
  _count: { select: { comments: true, attachments: true } },
} satisfies Prisma.OrderInclude;

const detailInclude = {
  hub: true,
  carrier: true,
  createdBy: true,
  assignedTo: true,
  subOrders: { orderBy: { sortIndex: 'asc' as const } },
  operations: { orderBy: { sortIndex: 'asc' as const } },
  supplies: { orderBy: { sortIndex: 'asc' as const } },
  attachments: true,
  _count: { select: { comments: true } },
} satisfies Prisma.OrderInclude;

type OrderListRow = Prisma.OrderGetPayload<{ include: typeof listInclude }>;
type OrderDetailRow = Prisma.OrderGetPayload<{ include: typeof detailInclude }>;

function mapListRow(row: OrderListRow): OrderListItemDto {
  return toOrderListItemDto({
    order: row,
    hub: row.hub,
    carrier: row.carrier,
    createdBy: row.createdBy,
    subOrders: row.subOrders,
    commentCount: row._count.comments,
    photoCount: row._count.attachments,
  });
}

function mapDetailRow(row: OrderDetailRow): OrderDetailDto {
  return toOrderDetailDto({
    order: row,
    hub: row.hub,
    carrier: row.carrier,
    createdBy: row.createdBy,
    subOrders: row.subOrders,
    commentCount: row._count.comments,
    photoCount: row.attachments.length,
    assignedTo: row.assignedTo,
    operations: row.operations,
    supplies: row.supplies,
    photos: row.attachments,
  });
}

/**
 * A draft carries a placeholder DRAFT-00N number; leaving DRAFT promotes it into the real
 * FR00XXXX sequence, so a READY order is never left labelled "DRAFT-". Shared by POST
 * /orders/:number/submit and the DRAFT -> READY case of POST /orders/:number/status, which
 * differ only in the event they record. Returns the order's new number.
 */
async function promoteDraftToReady(tx: Prisma.TransactionClient, orderId: string): Promise<string> {
  const nextNumber = await nextOrderNumber(tx);
  await tx.order.update({ where: { id: orderId }, data: { status: OrderStatus.READY, number: nextNumber } });

  const subOrders = await tx.subOrder.findMany({ where: { orderId }, orderBy: { sortIndex: 'asc' } });
  await Promise.all(
    subOrders.map((sub, index) => tx.subOrder.update({ where: { id: sub.id }, data: { code: `${nextNumber}-${index + 1}` } })),
  );

  return nextNumber;
}

export interface OrderListResult {
  items: OrderListItemDto[];
  total: number;
  page: number;
  limit: number;
  tabCounts: TabCounts;
}

export interface BolPdfResult {
  filename: string;
  bytes: Uint8Array;
}

// A kanban column shows a working set, not the whole backlog; `total` still reports the real count.
const PIPELINE_ORDERS_PER_COLUMN = 20;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async listOrders(query: OrderListQuery, user: AuthenticatedUser): Promise<OrderListResult> {
    const commonWhere = buildCommonWhere(query, user.companyId);
    const where = buildListWhere(commonWhere, query.tab);

    const [rows, total, tabCounts] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: listInclude,
        orderBy: [{ scheduledAt: 'desc' }, { number: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
      computeTabCounts(this.prisma, commonWhere),
    ]);

    return { items: rows.map(mapListRow), total, page: query.page, limit: query.limit, tabCounts };
  }

  async exportOrdersCsv(query: OrderListQuery, user: AuthenticatedUser): Promise<OrderListItemDto[]> {
    const commonWhere = buildCommonWhere(query, user.companyId);
    const where = buildListWhere(commonWhere, query.tab);
    const rows = await this.prisma.order.findMany({
      where,
      include: listInclude,
      orderBy: [{ scheduledAt: 'desc' }, { number: 'desc' }],
    });
    return rows.map(mapListRow);
  }

  async getOrderDetail(number: string): Promise<OrderDetailDto> {
    const row = await this.prisma.order.findUnique({ where: { number }, include: detailInclude });
    if (!row) throw new NotFoundException(`Order ${number} not found`);
    return mapDetailRow(row);
  }

  async getTimeline(number: string): Promise<OrderTimelineEntryDto[]> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    const events = await this.prisma.orderEvent.findMany({
      where: { orderId: order.id },
      include: { actor: true },
      orderBy: { occurredAt: 'desc' },
    });
    return events.map((event) => toOrderTimelineEntryDto(event, event.actor));
  }

  async createOrder(input: CreateOrderInput, user: AuthenticatedUser): Promise<OrderDetailDto> {
    const hub = await this.prisma.hub.findUnique({ where: { code: input.hubCode } });
    if (!hub) throw new BadRequestException(`Unknown hub code: ${input.hubCode}`);
    if (input.carrierId) {
      const carrier = await this.prisma.carrier.findUnique({ where: { id: input.carrierId } });
      if (!carrier) throw new BadRequestException(`Unknown carrierId: ${input.carrierId}`);
    }

    const orderId = await this.prisma.$transaction(async (tx) => {
      const isDraft = input.asDraft === true;
      // Number generation must live inside the same transaction as the insert: the advisory
      // lock in nextOrderNumber/nextDraftNumber only serializes concurrent callers for as
      // long as this transaction holds it.
      const number = isDraft ? await nextDraftNumber(tx) : await nextOrderNumber(tx);

      const order = await tx.order.create({
        data: {
          number,
          status: isDraft ? OrderStatus.DRAFT : OrderStatus.READY,
          type: input.type,
          hubId: hub.id,
          refN: input.refN,
          scheduledAt: new Date(input.scheduledAt),
          carrierId: input.carrierId,
          driverName: input.driverName,
          selfPickup: input.selfPickup ?? false,
          trailerType: input.trailerType,
          destination: input.destination,
          declaredQty: input.declaredQty,
          unitType: input.unitType,
          services: input.services,
          createdById: user.id,
          companyId: user.companyId,
        },
      });

      if (input.type === OrderType.CONSOLIDATION && input.subOrders) {
        await tx.subOrder.createMany({
          data: input.subOrders.map((subOrder, index) => ({
            orderId: order.id,
            code: `${number}-${index + 1}`,
            refN: subOrder.refN,
            palletQty: subOrder.palletQty,
            sortIndex: index,
          })),
        });
      }

      if (input.comment) {
        await tx.comment.create({ data: { orderId: order.id, userId: user.id, body: input.comment } });
      }

      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: OrderEventKind.CREATED,
          label: `Order ${number} created`,
          occurredAt: new Date(),
          actorId: user.id,
        },
      });

      return order.id;
    });

    const created = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: detailInclude });
    return mapDetailRow(created);
  }

  async updateOrder(number: string, input: UpdateOrderInput, user: AuthenticatedUser): Promise<OrderDetailDto> {
    const existing = await this.prisma.order.findUnique({ where: { number } });
    if (!existing) throw new NotFoundException(`Order ${number} not found`);
    if (existing.status !== OrderStatus.DRAFT) throw new ConflictException('Only draft orders can be edited');

    let hubId: string | undefined;
    if (input.hubCode !== undefined) {
      const hub = await this.prisma.hub.findUnique({ where: { code: input.hubCode } });
      if (!hub) throw new BadRequestException(`Unknown hub code: ${input.hubCode}`);
      hubId = hub.id;
    }
    if (input.carrierId !== undefined) {
      const carrier = await this.prisma.carrier.findUnique({ where: { id: input.carrierId } });
      if (!carrier) throw new BadRequestException(`Unknown carrierId: ${input.carrierId}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: existing.id },
        data: {
          ...(input.type !== undefined && { type: input.type }),
          ...(hubId !== undefined && { hubId }),
          ...(input.refN !== undefined && { refN: input.refN }),
          ...(input.scheduledAt !== undefined && { scheduledAt: new Date(input.scheduledAt) }),
          ...(input.carrierId !== undefined && { carrierId: input.carrierId }),
          ...(input.driverName !== undefined && { driverName: input.driverName }),
          ...(input.selfPickup !== undefined && { selfPickup: input.selfPickup }),
          ...(input.trailerType !== undefined && { trailerType: input.trailerType }),
          ...(input.destination !== undefined && { destination: input.destination }),
          ...(input.declaredQty !== undefined && { declaredQty: input.declaredQty }),
          ...(input.unitType !== undefined && { unitType: input.unitType }),
          ...(input.services !== undefined && { services: input.services }),
        },
      });

      if (input.comment) {
        await tx.comment.create({ data: { orderId: existing.id, userId: user.id, body: input.comment } });
      }

      if (input.subOrders) {
        await tx.subOrder.deleteMany({ where: { orderId: existing.id } });
        await tx.subOrder.createMany({
          data: input.subOrders.map((subOrder, index) => ({
            orderId: existing.id,
            code: `${existing.number}-${index + 1}`,
            refN: subOrder.refN,
            palletQty: subOrder.palletQty,
            sortIndex: index,
          })),
        });
      }
    });

    return this.getOrderDetail(number);
  }

  async submitOrder(number: string, user: AuthenticatedUser): Promise<OrderDetailDto> {
    const existing = await this.prisma.order.findUnique({ where: { number } });
    if (!existing) throw new NotFoundException(`Order ${number} not found`);
    if (existing.status !== OrderStatus.DRAFT) throw new ConflictException('Only draft orders can be submitted');

    const submittedNumber = await this.prisma.$transaction(async (tx) => {
      const nextNumber = await promoteDraftToReady(tx, existing.id);
      await tx.orderEvent.create({
        data: {
          orderId: existing.id,
          kind: OrderEventKind.SUBMITTED,
          label: `Order submitted as ${nextNumber}`,
          occurredAt: new Date(),
          actorId: user.id,
        },
      });
      return nextNumber;
    });

    return this.getOrderDetail(submittedNumber);
  }

  async getComments(number: string): Promise<CommentDto[]> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    const comments = await this.prisma.comment.findMany({
      where: { orderId: order.id },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
    return comments.map((comment) => toCommentDto(comment, comment.user));
  }

  async addComment(number: string, input: CreateCommentInput, user: AuthenticatedUser): Promise<CommentDto> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    const comment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { orderId: order.id, userId: user.id, body: input.body },
        include: { user: true },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: OrderEventKind.NOTE_ADDED,
          label: `Comment added by ${created.user.shortCode}`,
          occurredAt: created.createdAt,
          actorId: user.id,
        },
      });
      return created;
    });

    return toCommentDto(comment, comment.user);
  }

  async addOperation(number: string, input: CreateOperationInput, user: AuthenticatedUser): Promise<OrderDetailDto> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    const appliedAt = input.appliedAt ? new Date(input.appliedAt) : new Date();

    await this.prisma.$transaction(async (tx) => {
      const last = await tx.operation.findFirst({
        where: { orderId: order.id },
        orderBy: { sortIndex: 'desc' },
        select: { sortIndex: true },
      });
      await tx.operation.create({
        data: {
          orderId: order.id,
          kind: input.kind,
          trailer: input.trailer,
          qty: input.qty,
          unitType: input.unitType,
          appliedAt,
          billable: input.billable ?? false,
          sortIndex: (last?.sortIndex ?? -1) + 1,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: OrderEventKind.OPERATION_ADDED,
          label: `${input.kind} ${input.qty} recorded`,
          occurredAt: appliedAt,
          actorId: user.id,
        },
      });
    });

    return this.getOrderDetail(number);
  }

  async addSupply(number: string, input: CreateSupplyInput): Promise<OrderDetailDto> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    await this.prisma.$transaction(async (tx) => {
      const last = await tx.supply.findFirst({
        where: { orderId: order.id },
        orderBy: { sortIndex: 'desc' },
        select: { sortIndex: true },
      });
      await tx.supply.create({
        data: {
          orderId: order.id,
          sku: input.sku,
          category: input.category,
          qty: input.qty,
          unitPriceCents: input.unitPriceCents,
          // Derived here and never accepted from the client: a line total is money.
          lineTotalCents: input.qty * input.unitPriceCents,
          sortIndex: (last?.sortIndex ?? -1) + 1,
        },
      });
      const subtotal = await tx.supply.aggregate({
        where: { orderId: order.id },
        _sum: { lineTotalCents: true },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { totalCents: subtotal._sum.lineTotalCents ?? 0 },
      });
    });

    return this.getOrderDetail(number);
  }

  async changeStatus(number: string, input: UpdateOrderStatusInput, user: AuthenticatedUser): Promise<OrderDetailDto> {
    const existing = await this.prisma.order.findUnique({ where: { number } });
    if (!existing) throw new NotFoundException(`Order ${number} not found`);

    const transition = checkTransition(existing.type, existing.status, input.status);
    if (!transition.ok) throw new BadRequestException(transition.reason);

    // Role check comes after the transition check so a dispatcher attempting an illegal move
    // is told the move is illegal rather than that they lack the role for it.
    if (!canRoleTransition(user.role, existing.status, input.status)) {
      throw new ForbiddenException(
        `Your role may only move an order from ${statusLabel(OrderStatus.DRAFT)} to ${statusLabel(OrderStatus.READY)}`,
      );
    }

    const resultingNumber = await this.prisma.$transaction(async (tx) => {
      const isDraftPromotion = existing.status === OrderStatus.DRAFT && input.status === OrderStatus.READY;
      const nextNumber = isDraftPromotion
        ? await promoteDraftToReady(tx, existing.id)
        : await tx.order.update({ where: { id: existing.id }, data: { status: input.status } }).then((o) => o.number);

      await tx.orderEvent.create({
        data: {
          orderId: existing.id,
          kind: OrderEventKind.STATUS_CHANGED,
          label: `Status changed to ${statusLabel(input.status)}`,
          occurredAt: new Date(),
          actorId: user.id,
        },
      });
      return nextNumber;
    });

    return this.getOrderDetail(resultingNumber);
  }

  /**
   * Same filter predicate as the list, plus the column's own status. The two are nested
   * under AND rather than merged: a `status` filter of NEW/IN_PROGRESS already writes a
   * `status` key, and a flat spread would silently drop one of them.
   */
  async getPipeline(query: PipelineQuery, user: AuthenticatedUser): Promise<PipelineResponse> {
    const filtered = buildListWhere(buildCommonWhere(query, user.companyId), query.tab);

    const columns = await Promise.all(
      ORDER_STATUSES.map(async (status) => {
        const where: Prisma.OrderWhereInput = { AND: [filtered, { status }] };
        const [rows, total] = await Promise.all([
          this.prisma.order.findMany({
            where,
            include: listInclude,
            orderBy: [{ scheduledAt: 'desc' }, { number: 'desc' }],
            take: PIPELINE_ORDERS_PER_COLUMN,
          }),
          this.prisma.order.count({ where }),
        ]);
        return { status, label: statusLabel(status), total, orders: rows.map(mapListRow) };
      }),
    );

    return { columns };
  }

  async createShareLink(number: string): Promise<ShareLinkDto> {
    const order = await this.prisma.order.findUnique({ where: { number }, select: { id: true, number: true } });
    if (!order) throw new NotFoundException(`Order ${number} not found`);

    const token = signShareToken(this.jwtService, this.jwtSecret(), order.number, order.id);
    const url = `${this.webOrigin()}/share/${token}`;

    return {
      url,
      expiresAt: new Date(Date.now() + SHARE_TOKEN_TTL_SECONDS * 1000).toISOString(),
      qrSvg: await QRCode.toString(url, { type: 'svg', margin: 1, width: 240 }),
    };
  }

  async getSharedOrder(token: string): Promise<SharedOrderDto> {
    const payload = verifyShareToken(this.jwtService, this.jwtSecret(), token);
    // A bad or expired token must not reveal whether the order exists, so both failures are 404.
    if (!payload) throw new NotFoundException('Share link is invalid or has expired');

    const order = await this.prisma.order.findUnique({
      where: { id: payload.sub },
      include: { hub: true, carrier: true, subOrders: { orderBy: { sortIndex: 'asc' } } },
    });
    if (!order) throw new NotFoundException('Share link is invalid or has expired');

    return toSharedOrderDto({ order, hub: order.hub, carrier: order.carrier, subOrders: order.subOrders });
  }

  async buildBol(number: string): Promise<BolPdfResult> {
    const row = await this.prisma.order.findUnique({ where: { number }, include: detailInclude });
    if (!row) throw new NotFoundException(`Order ${number} not found`);

    const bytes = await buildBolPdf(mapDetailRow(row), row.hub.address);
    return { filename: `bol-${row.number}.pdf`, bytes };
  }

  private jwtSecret(): string {
    return this.configService.get('JWT_SECRET', { infer: true });
  }

  /**
   * Share URLs point at the browser app: PUBLIC_WEB_ORIGIN when set, otherwise the first
   * CORS origin, which is the right answer for local dev and nothing else.
   */
  private webOrigin(): string {
    const explicit = this.configService.get('PUBLIC_WEB_ORIGIN', { infer: true }).trim();
    if (explicit) return explicit.replace(/\/$/, '');

    const [first] = this.configService.get('CORS_ORIGINS', { infer: true });
    return (first ?? '').replace(/\/$/, '');
  }
}
