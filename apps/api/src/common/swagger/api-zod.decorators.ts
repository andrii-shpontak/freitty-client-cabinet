import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { z, type ZodObject } from 'zod';
import { arraySchemaRef, schemaRef, type ApiSchemaName } from './api-schemas';

export function ApiZodBody(name: ApiSchemaName): MethodDecorator {
  return ApiBody({ schema: schemaRef(name) });
}

interface ApiZodResponseOptions {
  status: number;
  schema: ApiSchemaName;
  description: string;
  isArray?: boolean;
}

export function ApiZodResponse({ status, schema, description, isArray }: ApiZodResponseOptions) {
  return ApiResponse({
    status,
    description,
    schema: isArray ? arraySchemaRef(schema) : schemaRef(schema),
  });
}

/**
 * Expands a Zod object into one `?param=` entry each. Query strings are flat, so the
 * schema cannot be referenced as a single component the way a body can.
 */
export function ApiZodQuery(schema: ZodObject) {
  const json = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'input',
    unrepresentable: 'any',
  });
  const required = new Set(json.required ?? []);
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([name, property]) => {
      // Swagger UI renders `parameter.description`, not the one nested in its schema, so a
      // `.describe()` on the contract field has to be hoisted a level to be visible.
      const { description, ...schema } = property as SchemaObject;
      return ApiQuery({ name, description, required: required.has(name), schema });
    }),
  );
}

export function ApiErrorResponse(status: number, description: string) {
  return ApiResponse({ status, description, schema: schemaRef('ErrorResponse') });
}

export function ApiValidationErrorResponse(description = 'Request failed schema validation.') {
  return ApiResponse({ status: 400, description, schema: schemaRef('ValidationErrorResponse') });
}
