import type { Env } from './env.schema';

/** A complete Env for specs that build a ConfigService by hand. Three carried their own copy
 * and two had already fallen behind the schema, hiding it behind `as Env`. */
export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://freitty:freitty@localhost:5435/freitty?schema=public',
    PORT: 3001,
    JWT_SECRET: 'test-secret',
    JWT_ACCESS_TTL: '15m',
    REFRESH_TTL_DAYS: 30,
    GOOGLE_CLIENT_ID: '',
    AUTH_DEV_LOGIN_ENABLED: true,
    CORS_ORIGINS: ['http://localhost:5173'],
    PUBLIC_WEB_ORIGIN: '',
    COOKIE_SAMESITE: 'lax',
    NODE_ENV: 'test',
    ...overrides,
  };
}
