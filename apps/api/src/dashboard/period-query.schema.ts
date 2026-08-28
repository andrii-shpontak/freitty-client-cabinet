import { z } from 'zod';

// Only "<N>d" (e.g. "30d") is used anywhere in the spec; this keeps the endpoint
// forward-compatible with other window sizes without contracts needing a schema for it.
export const periodQuerySchema = z
  .string()
  .regex(/^\d+d$/, 'period must look like "30d"')
  .default('30d')
  .transform((value) => Number.parseInt(value, 10));

export type PeriodDays = z.infer<typeof periodQuerySchema>;
