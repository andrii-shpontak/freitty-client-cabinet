import { Injectable, PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Lets other workers validate request bodies/queries with a shared @freitty/contracts schema. */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown): unknown {
    return this.schema.parse(value);
  }
}
