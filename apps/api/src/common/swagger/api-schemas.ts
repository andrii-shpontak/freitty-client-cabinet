import type {
  ReferenceObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { z, type ZodType } from 'zod';
import {
  authResponseSchema,
  carrierDtoSchema,
  commentDtoSchema,
  createCommentInputSchema,
  createOperationInputSchema,
  createOrderInputSchema,
  createSupplyInputSchema,
  dashboardActivityDtoSchema,
  dashboardSummaryDtoSchema,
  devLoginInputSchema,
  googleLoginInputSchema,
  hubDtoSchema,
  operationDtoSchema,
  orderDetailDtoSchema,
  orderListItemDtoSchema,
  orderListResponseSchema,
  orderTimelineEntryDtoSchema,
  pipelineColumnDtoSchema,
  pipelineResponseSchema,
  shareLinkDtoSchema,
  sharedOrderDtoSchema,
  subOrderDtoSchema,
  supplyDtoSchema,
  updateOrderInputSchema,
  updateOrderStatusInputSchema,
  userDtoSchema,
} from '@freitty/contracts';

// Mirrors what DomainExceptionFilter actually sends; Nest's built-in HttpException body
// has the same statusCode/message pair, so one component covers both sources.
const errorResponseSchema = z.object({
  statusCode: z.number(),
  message: z.string(),
});

const validationErrorResponseSchema = errorResponseSchema.extend({
  errors: z.array(z.object({ path: z.string(), message: z.string() })),
});

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  db: z.literal('up'),
});

/**
 * Converted with `io: 'input'`: a field carrying `.default()` is advertised as optional,
 * and `z.coerce` fields keep the type the caller is expected to send.
 */
const requestSchemas = {
  GoogleLoginInput: googleLoginInputSchema,
  DevLoginInput: devLoginInputSchema,
  CreateOrderInput: createOrderInputSchema,
  UpdateOrderInput: updateOrderInputSchema,
  CreateCommentInput: createCommentInputSchema,
  CreateOperationInput: createOperationInputSchema,
  CreateSupplyInput: createSupplyInputSchema,
  UpdateOrderStatusInput: updateOrderStatusInputSchema,
} satisfies Record<string, ZodType>;

/** Converted with `io: 'output'`: defaults and coercions are already applied. */
const responseSchemas = {
  AuthResponse: authResponseSchema,
  UserDto: userDtoSchema,
  CarrierDto: carrierDtoSchema,
  HubDto: hubDtoSchema,
  DashboardSummaryDto: dashboardSummaryDtoSchema,
  DashboardActivityDto: dashboardActivityDtoSchema,
  OrderListResponse: orderListResponseSchema,
  OrderListItemDto: orderListItemDtoSchema,
  OrderDetailDto: orderDetailDtoSchema,
  SubOrderDto: subOrderDtoSchema,
  OperationDto: operationDtoSchema,
  SupplyDto: supplyDtoSchema,
  OrderTimelineEntryDto: orderTimelineEntryDtoSchema,
  CommentDto: commentDtoSchema,
  PipelineResponse: pipelineResponseSchema,
  PipelineColumnDto: pipelineColumnDtoSchema,
  ShareLinkDto: shareLinkDtoSchema,
  SharedOrderDto: sharedOrderDtoSchema,
  HealthResponse: healthResponseSchema,
  ErrorResponse: errorResponseSchema,
  ValidationErrorResponse: validationErrorResponseSchema,
} satisfies Record<string, ZodType>;

export type ApiSchemaName = keyof typeof requestSchemas | keyof typeof responseSchemas;

export function schemaRef(name: ApiSchemaName): ReferenceObject {
  return { $ref: `#/components/schemas/${name}` };
}

export function arraySchemaRef(name: ApiSchemaName): SchemaObject {
  return { type: 'array', items: schemaRef(name) };
}

/**
 * Converting a whole registry in one pass — rather than each schema on its own — is what
 * makes a shared sub-schema come out as a `$ref` instead of being inlined at every use.
 */
function convert(
  schemas: Record<string, ZodType>,
  io: 'input' | 'output',
): Record<string, SchemaObject> {
  const registry = z.registry<{ id: string }>();
  for (const [id, schema] of Object.entries(schemas)) {
    registry.add(schema, { id });
  }
  const { schemas: converted } = z.toJSONSchema(registry, {
    target: 'openapi-3.0',
    io,
    // Zod constructs with no JSON Schema equivalent (a transform's output, say) become
    // `{}` rather than aborting the whole document.
    unrepresentable: 'any',
    uri: (id) => `#/components/schemas/${id}`,
  });
  return converted as Record<string, SchemaObject>;
}

export function buildApiSchemaComponents(): Record<string, SchemaObject> {
  return { ...convert(requestSchemas, 'input'), ...convert(responseSchemas, 'output') };
}
