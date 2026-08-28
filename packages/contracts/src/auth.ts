import { z } from 'zod';
import { userRoleSchema } from './enums.js';

export const userDtoSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string(),
  shortCode: z.string(),
  role: userRoleSchema,
  avatarUrl: z.url().nullable(),
  companyName: z.string(),
});
export type UserDto = z.infer<typeof userDtoSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number(),
  user: userDtoSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const googleLoginInputSchema = z.object({
  idToken: z.string(),
});
export type GoogleLoginInput = z.infer<typeof googleLoginInputSchema>;

export const devLoginInputSchema = z.object({
  email: z.email(),
});
export type DevLoginInput = z.infer<typeof devLoginInputSchema>;
