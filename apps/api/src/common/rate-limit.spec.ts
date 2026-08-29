import { describe, expect, it } from 'vitest';
import {
  AUTH_MAX_PER_MINUTE,
  GLOBAL_MAX_PER_MINUTE,
  keyForRequest,
  maxForRequest,
} from './rate-limit';

describe('maxForRequest', () => {
  it('gives auth routes the stricter ceiling', () => {
    expect(maxForRequest({ url: '/api/v1/auth/google' })).toBe(AUTH_MAX_PER_MINUTE);
    expect(maxForRequest({ url: '/api/v1/auth/refresh' })).toBe(AUTH_MAX_PER_MINUTE);
  });

  it('keeps the stricter ceiling when a query string follows', () => {
    expect(maxForRequest({ url: '/api/v1/auth/google?next=/orders' })).toBe(AUTH_MAX_PER_MINUTE);
  });

  it('gives every other route the global ceiling', () => {
    expect(maxForRequest({ url: '/api/v1/orders' })).toBe(GLOBAL_MAX_PER_MINUTE);
    expect(maxForRequest({ url: '/api/v1/health' })).toBe(GLOBAL_MAX_PER_MINUTE);
  });

  // The prefix is matched against the full path including the global prefix; a route that
  // merely starts with the word would otherwise inherit the auth ceiling by accident.
  it('does not mistake a lookalike path for an auth route', () => {
    expect(maxForRequest({ url: '/api/v1/authors' })).toBe(GLOBAL_MAX_PER_MINUTE);
  });

  it('is strictly tighter on auth than globally', () => {
    expect(AUTH_MAX_PER_MINUTE).toBeLessThan(GLOBAL_MAX_PER_MINUTE);
  });
});

describe('keyForRequest', () => {
  // Regression guard: sharing one counter let ordinary browsing exhaust the auth allowance
  // and 429 the silent refresh, ending the session mid-session.
  it('counts auth routes separately from the rest', () => {
    const ip = '203.0.113.7';
    expect(keyForRequest({ ip, url: '/api/v1/auth/refresh' })).not.toBe(
      keyForRequest({ ip, url: '/api/v1/orders' }),
    );
  });

  it('keeps one bucket per client for non-auth traffic', () => {
    expect(keyForRequest({ ip: '203.0.113.7', url: '/api/v1/orders' })).toBe(
      keyForRequest({ ip: '203.0.113.7', url: '/api/v1/dashboard' }),
    );
  });

  it('never mixes two clients into one bucket', () => {
    expect(keyForRequest({ ip: '203.0.113.7', url: '/api/v1/auth/google' })).not.toBe(
      keyForRequest({ ip: '198.51.100.4', url: '/api/v1/auth/google' }),
    );
  });
});
