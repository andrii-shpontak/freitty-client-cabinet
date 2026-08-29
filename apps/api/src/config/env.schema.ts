import { z } from 'zod';

// Matches the loopback origins browsers treat as trustworthy, so a Secure cookie still
// works over plain http there. Anywhere else a cross-site cookie needs real TLS.
const LOOPBACK_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().int().positive().default(3001),
    JWT_SECRET: z.string().min(1),
    JWT_ACCESS_TTL: z.string().default('15m'),
    REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    GOOGLE_CLIENT_ID: z.string().default(''),
    AUTH_DEV_LOGIN_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    // Comma-separated on the wire, split once here: every consumer wants the list, and the
    // same split/trim had grown a copy in main.ts, the share-link builder and the auth
    // controller.
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    // Base of every share link. Kept separate from CORS_ORIGINS because that list is a
    // whitelist with no meaningful order: reading a URL out of its first entry silently
    // pointed production share links at whatever happened to be listed first.
    PUBLIC_WEB_ORIGIN: z.string().default(''),
    // SameSite policy of the refresh cookie. 'lax' holds only while the SPA and the API share
    // a site, as localhost:5173 and localhost:3001 do. A split deploy is cross-site, and there
    // 'lax' withholds the cookie from the silent refresh: the session dies at the next reload.
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  })
  .superRefine((env, ctx) => {
    if (env.COOKIE_SAMESITE !== 'none') return;
    // 'none' attaches the refresh cookie to requests from any site, leaving this whitelist as
    // the only thing deciding who can act on the session: a wildcard hands it to every site,
    // a plaintext origin to anyone on the network. Fail the deploy rather than serve that.
    const unsafe = env.CORS_ORIGINS.filter(
      (origin) => !origin.startsWith('https://') && !LOOPBACK_ORIGIN.test(origin),
    );
    if (unsafe.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: `COOKIE_SAMESITE=none sends the refresh cookie cross-site, so every allowed origin must be HTTPS. Rejected: ${unsafe.join(', ')}`,
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${JSON.stringify(z.treeifyError(result.error), null, 2)}`);
  }
  return result.data;
}
