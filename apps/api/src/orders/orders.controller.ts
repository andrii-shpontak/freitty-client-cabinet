import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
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
  UserRole,
  type ShareLinkDto,
  type SharedOrderDto,
  type UpdateOrderInput,
  updateOrderInputSchema,
  type UpdateOrderStatusInput,
  updateOrderStatusInputSchema,
} from '@freitty/contracts';
import type { FastifyReply } from 'fastify';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/guards/auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { schemaRef } from '../common/swagger/api-schemas';
import {
  ApiErrorResponse,
  ApiValidationErrorResponse,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger/api-zod.decorators';
import { ordersToCsv } from './order-csv';
import { type OrderListResult, OrdersService } from './orders.service';

const ORDER_NUMBER_PARAM = {
  name: 'number',
  description: 'Order number, either a live FR number or a DRAFT placeholder.',
  example: 'FR001676',
} as const;

@ApiTags('Orders')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Missing or expired access token.',
  schema: schemaRef('ErrorResponse'),
})
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List orders of the signed-in company' })
  @ApiZodQuery(orderListQuerySchema)
  @ApiZodResponse({
    status: 200,
    schema: 'OrderListResponse',
    description: 'One page of orders plus the tab counts.',
  })
  @ApiValidationErrorResponse('Query string failed schema validation.')
  async list(
    @Query(new ZodValidationPipe(orderListQuerySchema)) query: OrderListQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderListResult> {
    return this.ordersService.listOrders(query, user);
  }

  // Must be registered before ':number' so Nest doesn't route "export.csv" as an order number.
  @Get('export.csv')
  @ApiOperation({
    summary: 'Download the filtered order list as CSV',
    description:
      'Accepts the same filters as GET /orders, but ignores page and limit and exports every match.',
  })
  @ApiZodQuery(orderListQuerySchema)
  @ApiProduces('text/csv')
  @ApiResponse({
    status: 200,
    description: 'CSV attachment named orders-export-YYYY-MM-DD.csv.',
    content: { 'text/csv': { schema: { type: 'string' } } },
  })
  @ApiValidationErrorResponse('Query string failed schema validation.')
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
  @ApiOperation({
    summary: 'Get the kanban board grouped by status',
    description:
      'Every status is returned as a column; each column carries its full count but at most 20 orders.',
  })
  @ApiZodQuery(pipelineQuerySchema)
  @ApiZodResponse({
    status: 200,
    schema: 'PipelineResponse',
    description: 'One column per order status.',
  })
  @ApiValidationErrorResponse('Query string failed schema validation.')
  async pipeline(
    @Query(new ZodValidationPipe(pipelineQuerySchema)) query: PipelineQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PipelineResponse> {
    return this.ordersService.getPipeline(query, user);
  }

  @Get('shared/:token')
  @Public()
  @ApiSecurity({})
  @ApiOperation({
    summary: 'Get a read-only order snapshot by share token',
    description: 'The token in the path is the credential; no access token is required.',
  })
  @ApiParam({
    name: 'token',
    description: 'Signed token issued by POST /orders/{number}/share.',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJvcmRlci1pZCJ9.signature',
  })
  @ApiZodResponse({
    status: 200,
    schema: 'SharedOrderDto',
    description: 'Public subset of the order.',
  })
  @ApiErrorResponse(404, 'Share link is invalid or has expired.')
  async shared(@Param('token') token: string): Promise<SharedOrderDto> {
    return this.ordersService.getSharedOrder(token);
  }

  @Get(':number')
  @ApiOperation({ summary: 'Get one order by number' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodResponse({
    status: 200,
    schema: 'OrderDetailDto',
    description: 'The order with its sub-orders, operations, supplies and photos.',
  })
  @ApiErrorResponse(404, 'No order with that number.')
  async detail(@Param('number') number: string): Promise<OrderDetailDto> {
    return this.ordersService.getOrderDetail(number);
  }

  @Get(':number/timeline')
  @ApiOperation({ summary: 'List the events recorded on an order' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodResponse({
    status: 200,
    schema: 'OrderTimelineEntryDto',
    isArray: true,
    description: 'Events, newest first.',
  })
  @ApiErrorResponse(404, 'No order with that number.')
  async timeline(@Param('number') number: string): Promise<OrderTimelineEntryDto[]> {
    return this.ordersService.getTimeline(number);
  }

  @Get(':number/comments')
  @ApiOperation({ summary: 'List comments on an order' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodResponse({
    status: 200,
    schema: 'CommentDto',
    isArray: true,
    description: 'Comments, oldest first.',
  })
  @ApiErrorResponse(404, 'No order with that number.')
  async comments(@Param('number') number: string): Promise<CommentDto[]> {
    return this.ordersService.getComments(number);
  }

  @Get(':number/bol.pdf')
  @ApiOperation({ summary: 'Download the bill of lading as PDF' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiProduces('application/pdf')
  @ApiResponse({
    status: 200,
    description: 'PDF attachment named bol-{number}.pdf.',
    content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrorResponse(404, 'No order with that number.')
  async bolPdf(@Param('number') number: string, @Res() reply: FastifyReply): Promise<void> {
    const { filename, bytes } = await this.ordersService.buildBol(number);
    reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(Buffer.from(bytes));
  }

  @Post()
  @ApiOperation({
    summary: 'Create an order',
    description:
      'With asDraft the order starts as DRAFT under a DRAFT-00N placeholder number; otherwise it is created READY with the next FR number.',
  })
  @ApiZodBody('CreateOrderInput')
  @ApiZodResponse({ status: 201, schema: 'OrderDetailDto', description: 'The created order.' })
  @ApiValidationErrorResponse(
    'Body failed schema validation, or hubCode / carrierId does not exist.',
  )
  async create(
    @Body(new ZodValidationPipe(createOrderInputSchema)) body: CreateOrderInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.createOrder(body, user);
  }

  @Patch(':number')
  @ApiOperation({
    summary: 'Edit a draft order',
    description: 'Only an order still in DRAFT is editable; any other status is rejected with 409.',
  })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodBody('UpdateOrderInput')
  @ApiZodResponse({ status: 200, schema: 'OrderDetailDto', description: 'The updated order.' })
  @ApiValidationErrorResponse(
    'Body failed schema validation, or hubCode / carrierId does not exist.',
  )
  @ApiErrorResponse(404, 'No order with that number.')
  @ApiErrorResponse(409, 'The order has left DRAFT and can no longer be edited.')
  async update(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(updateOrderInputSchema)) body: UpdateOrderInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.updateOrder(number, body, user);
  }

  @Post(':number/submit')
  @ApiOperation({
    summary: 'Submit a draft order',
    description:
      'Moves the draft to READY and replaces its DRAFT-00N placeholder with the next FR number, so the response carries a different number than the path.',
  })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodResponse({
    status: 201,
    schema: 'OrderDetailDto',
    description: 'The submitted order under its new number.',
  })
  @ApiErrorResponse(404, 'No order with that number.')
  @ApiErrorResponse(409, 'The order is not a draft.')
  async submit(
    @Param('number') number: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.submitOrder(number, user);
  }

  @Post(':number/comments')
  @ApiOperation({ summary: 'Add a comment to an order' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodBody('CreateCommentInput')
  @ApiZodResponse({ status: 201, schema: 'CommentDto', description: 'The created comment.' })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'No order with that number.')
  async addComment(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(createCommentInputSchema)) body: CreateCommentInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommentDto> {
    return this.ordersService.addComment(number, body, user);
  }

  @Post(':number/operations')
  @ApiOperation({ summary: 'Record an operation on an order' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodBody('CreateOperationInput')
  @ApiZodResponse({
    status: 201,
    schema: 'OrderDetailDto',
    description: 'The order with the new operation.',
  })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'No order with that number.')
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
  @ApiOperation({
    summary: 'Add a supply line to an order',
    description:
      'Admin only. The line total is derived from qty and unitPriceCents and refreshes the order total.',
  })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodBody('CreateSupplyInput')
  @ApiZodResponse({
    status: 201,
    schema: 'OrderDetailDto',
    description: 'The order with the new supply line.',
  })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(403, 'Caller is not an admin.')
  @ApiErrorResponse(404, 'No order with that number.')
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
  @ApiOperation({
    summary: 'Move an order to another status',
    description:
      'Legal transitions depend on the order type. A DRAFT to READY move also renumbers the order, so the response may carry a different number than the path.',
  })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodBody('UpdateOrderStatusInput')
  @ApiZodResponse({
    status: 200,
    schema: 'OrderDetailDto',
    description: 'The order in its new status.',
  })
  @ApiValidationErrorResponse(
    'Body failed schema validation, or the transition is not legal for this order.',
  )
  @ApiErrorResponse(403, 'The caller role may only move an order from DRAFT to READY.')
  @ApiErrorResponse(404, 'No order with that number.')
  async changeStatus(
    @Param('number') number: string,
    @Body(new ZodValidationPipe(updateOrderStatusInputSchema)) body: UpdateOrderStatusInput,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<OrderDetailDto> {
    return this.ordersService.changeStatus(number, body, user);
  }

  @Post(':number/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create a public share link for an order' })
  @ApiParam(ORDER_NUMBER_PARAM)
  @ApiZodResponse({
    status: 200,
    schema: 'ShareLinkDto',
    description: 'Share URL, QR code and expiry.',
  })
  @ApiErrorResponse(404, 'No order with that number.')
  async share(@Param('number') number: string): Promise<ShareLinkDto> {
    return this.ordersService.createShareLink(number);
  }
}
