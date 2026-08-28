import { z } from 'zod';

export const hubDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  province: z.string(),
  city: z.string(),
});
export type HubDto = z.infer<typeof hubDtoSchema>;

export const carrierDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  // Prisma model has `phone?`; not every seeded carrier has one.
  phone: z.string().nullable(),
});
export type CarrierDto = z.infer<typeof carrierDtoSchema>;
