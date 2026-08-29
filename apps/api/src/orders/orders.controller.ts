import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res } from '@nestjs/common';
import {
  type CommentDto,
  type CreateCommentInput,
  createCommentInputSchema,
  type CreateOperationInput,
  createOperationInputSchema,
  type CreateOrderInput,
  createOrderInputSchema,
  type CreateSupplyInput,
  createSupplyInputSchema,
  type OrderDetailDto,
  type OrderListQuery,
  type OrderTimelineEntryDto,
  orderListQuerySchema,
  type PipelineQuery,
  pipelineQuerySchema,
  type PipelineResponse,
  type ShareLinkDto,
  type SharedOrderDto,
  type UpdateOrderInput,
  updateOrderInputSchema,
  type UpdateOrderStatusInput,
  updateOrderStatusInputSchema,
  UserRole,
} from '@freitty/contracts';
import type { FastifyReply } from 'fastify';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ordersToCsv } from './order-csv';
import { type OrderListResult, OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(orderListQuerySchema)) query: OrderListQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderListResult> {
    return this.ordersService.listOrders(query, user);
  }

  // Must be registered before ':number' so Nest doesn't route "export.csv" as an order number.
  @Get('export.csv')
  async exportCsv(
    @Query(new ZodValidationPipe(orderListQuerySchema)) query: OrderListQuery,
    @CurrentUser() user: AuthenticatedUser,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const items = await this.ordersService.exportOrdersCsv(query, user);
    const csv = ordersToCsv(items);
    const filename = `orders-export-${new Date().toISOString().slice(0, 10)}.csv`;
    reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(csv);
  }

  // Also before ':number', for the same reason.
  @Get('pipeline')
  async pipeline(
    @Query(new ZodValidationPipe(pipelineQuerySchema)) query: PipelineQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PipelineResponse> {
    return this.ordersService.getPipeline(query, user);
  }

  @Get('shared/:token')
  @Public()
  async shared(@Param('token') token: string): Promise<SharedOrderDto> {
    return this.ordersService.getSharedOrder(token);
  }

  @Get(':number')
  async detail(@Param('number') number: string): Promise<OrderDetailDto> {
    return this.ordersService.getOrderDetail(number);
  }

  @Get(':number/timeline')
  async timeline(@Param('number') number: string): Promise<OrderTimelineEntryDto[]> {
    return this.ordersService.getTimeline(number);
  }

  @Get(':number/comments')
  async comments(@Param('number') number: string): Promise<CommentDto[]> {
    return this.ordersService.getComments(number);
  }

  @Get(':number/bol.pdf')
  async bolPdf(@Param('number') number: string, @Res() reply: FastifyReply): Promise<void> {
    const { filename, bytes } = await this.ordersService.buildBol(number);
    reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(Buffer.from(bytes));
  }

  @Post()
  async create(
    @Body(new ZodValidationPipe(createOrderInputSchema)) body: CreateOrderInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.createOrder(body, user);
  }

  @Patch(':number')
  async update(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(updateOrderInputSchema)) body: UpdateOrderInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.updateOrder(number, body, user);
  }

  @Post(':number/submit')
  async submit(@Param('number') number: string, @CurrentUser() user: AuthenticatedUser): Promise<OrderDetailDto> {
    return this.ordersService.submitOrder(number, user);
  }

  @Post(':number/comments')
  async addComment(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(createCommentInputSchema)) body: CreateCommentInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommentDto> {
    return this.ordersService.addComment(number, body, user);
  }

  @Post(':number/operations')
  async addOperation(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(createOperationInputSchema)) body: CreateOperationInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.addOperation(number, body, user);
  }

  // Supplies are billable, so only an admin may add one (contract RBAC table).
  @Post(':number/supplies')
  @Roles(UserRole.ADMIN)
  async addSupply(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(createSupplyInputSchema)) body: CreateSupplyInput,
  ): Promise<OrderDetailDto> {
    return this.ordersService.addSupply(number, body);
  }

  // Not @Roles-gated: a dispatcher may make exactly one transition (DRAFT -> READY), which is
  // only knowable once the order's current status is loaded — OrdersService enforces it.
  @Post(':number/status')
  @HttpCode(HttpStatus.OK)
  async changeStatus(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(updateOrderStatusInputSchema)) body: UpdateOrderStatusInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.changeStatus(number, body, user);
  }

  @Post(':number/share')
  @HttpCode(HttpStatus.OK)
  async share(@Param('number') number: string): Promise<ShareLinkDto> {
    return this.ordersService.createShareLink(number);
  }
}
