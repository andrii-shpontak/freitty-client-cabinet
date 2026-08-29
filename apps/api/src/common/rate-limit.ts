// Ceilings no human reaches: the order list is one request and the dashboard three, so a
// caller past these numbers is a loop, a crawler or an attack. The point is to cap what
// unattended traffic can cost on a usage-billed host, not to shape legitimate use.
export const GLOBAL_MAX_PER_MINUTE = 300;

// POST /auth/google verifies a Google signature before it can reject anyone, making it the
// only unauthenticated route that spends real CPU on a stranger's request. Everything else
// public either answers from a `SELECT 1` or fails an HMAC check first.
export const AUTH_MAX_PER_MINUTE = 20;

const AUTH_PREFIX = '/api/v1/auth/';

function isAuthRoute(url: string): boolean {
  return url.startsWith(AUTH_PREFIX);
}

export function maxForRequest(request: { url: string }): number {
  return isAuthRoute(request.url) ? AUTH_MAX_PER_MINUTE : GLOBAL_MAX_PER_MINUTE;
}

// Auth routes are counted in a bucket of their own. The limiter keys on one counter per IP by
// default, which would make the two ceilings share a single tally: opening the dashboard and a
// list is already a dozen requests, and those would spend the auth allowance and then 429 the
// silent refresh that keeps the session alive.
export function keyForRequest(request: { ip: string; url: string }): string {
  return isAuthRoute(request.url) ? `${request.ip}:auth` : request.ip;
}
