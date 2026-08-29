import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'secret',
  NODE_ENV: 'production',
};

describe('validateEnv — COOKIE_SAMESITE', () => {
  it('defaults to lax, which is what a same-site local run needs', () => {
    expect(validateEnv({ ...base }).COOKIE_SAMESITE).toBe('lax');
  });

  it('accepts none when every allowed origin is HTTPS', () => {
    const env = validateEnv({
      ...base,
      COOKIE_SAMESITE: 'none',
      CORS_ORIGINS: 'https://cabinet.vercel.app,https://admin.example.com',
    });
    expect(env.COOKIE_SAMESITE).toBe('none');
  });

  // The whole point of the guard: under `none` the cookie travels cross-site, so a plaintext
  // origin in the whitelist would hand the session to anyone on the network.
  it('refuses to boot when none is paired with a plaintext origin', () => {
    expect(() =>
      validateEnv({ ...base, COOKIE_SAMESITE: 'none', CORS_ORIGINS: 'http://cabinet.example.com' }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('refuses to boot when none is paired with a wildcard origin', () => {
    expect(() => validateEnv({ ...base, COOKIE_SAMESITE: 'none', CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it('still allows loopback alongside the deployed origin, since browsers trust it', () => {
    expect(() =>
      validateEnv({
        ...base,
        COOKIE_SAMESITE: 'none',
        CORS_ORIGINS: 'https://cabinet.vercel.app,http://localhost:5173',
      }),
    ).not.toThrow();
  });

  it('leaves a plaintext origin alone under lax, where the cookie never leaves the site', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGINS: 'http://localhost:5173' })).not.toThrow();
  });
});
