import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CreateOrderInput,
  OrderDetailDto,
  OrderListItemDto,
  OrderListQuery,
  OrderTimelineEntryDto,
  TabCounts,
  UpdateOrderInput,
} from '@freitty/contracts';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { buildCommonWhere, buildListWhere, computeTabCounts } from './order-filters';
import { toOrderDetailDto, toOrderListItemDto, toOrderTimelineEntryDto } from './order-dto.mapper';
import { nextDraftNumber, nextOrderNumber } from './order-number';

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

export interface OrderListResult {
  items: OrderListItemDto[];
  total: number;
  page: number;
  limit: number;
  tabCounts: TabCounts;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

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
          status: isDraft ? 'DRAFT' : 'READY',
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

      if (input.type === 'CONSOLIDATION' && input.subOrders) {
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
          kind: 'CREATED',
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
    if (existing.status !== 'DRAFT') throw new ConflictException('Only draft orders can be edited');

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
    if (existing.status !== 'DRAFT') throw new ConflictException('Only draft orders can be submitted');

    // A draft carries a placeholder DRAFT-00N number; submitting it promotes the order
    // into the real FR00XXXX sequence, so a READY order is never left labelled "DRAFT-".
    const submittedNumber = await this.prisma.$transaction(async (tx) => {
      const nextNumber = await nextOrderNumber(tx);
      await tx.order.update({
        where: { id: existing.id },
        data: { status: 'READY', number: nextNumber },
      });
      await tx.subOrder.findMany({ where: { orderId: existing.id }, orderBy: { sortIndex: 'asc' } }).then(
        (subOrders) =>
          Promise.all(
            subOrders.map((sub, index) =>
              tx.subOrder.update({
                where: { id: sub.id },
                data: { code: `${nextNumber}-${index + 1}` },
              }),
            ),
          ),
      );
      await tx.orderEvent.create({
        data: {
          orderId: existing.id,
          kind: 'SUBMITTED',
          label: `Order submitted as ${nextNumber}`,
          occurredAt: new Date(),
          actorId: user.id,
        },
      });
      return nextNumber;
    });

    return this.getOrderDetail(submittedNumber);
  }
}
