import { Body, Controller, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import {
  type CreateOrderInput,
  createOrderInputSchema,
  type OrderDetailDto,
  type OrderListQuery,
  type OrderTimelineEntryDto,
  orderListQuerySchema,
  type UpdateOrderInput,
  updateOrderInputSchema,
} from '@freitty/contracts';
import type { FastifyReply } from 'fastify';
import { CurrentUser } from '../common/decorators/current-user.decorator';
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

  @Get(':number')
  async detail(@Param('number') number: string): Promise<OrderDetailDto> {
    return this.ordersService.getOrderDetail(number);
  }

  @Get(':number/timeline')
  async timeline(@Param('number') number: string): Promise<OrderTimelineEntryDto[]> {
    return this.ordersService.getTimeline(number);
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
}
