import type { JwtService } from '@nestjs/jwt';

// Both token kinds are signed with JWT_SECRET, so the audience claim is what keeps them apart:
// access tokens carry no `aud`, so verifying against this audience rejects a replayed access
// token, and a share payload carries no role/companyId for AuthGuard to grant anything from.
export const SHARE_TOKEN_AUDIENCE = 'freitty:order-share';

export const SHARE_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface ShareTokenPayload {
  sub: string;
  number: string;
}

export function signShareToken(jwtService: JwtService, secret: string, orderNumber: string, orderId: string): string {
  return jwtService.sign(
    { sub: orderId, number: orderNumber } satisfies ShareTokenPayload,
    { secret, audience: SHARE_TOKEN_AUDIENCE, expiresIn: SHARE_TOKEN_TTL_SECONDS },
  );
}

/** Returns null for any token that is malformed, expired, wrongly signed, or not a share token. */
export function verifyShareToken(jwtService: JwtService, secret: string, token: string): ShareTokenPayload | null {
  try {
    const payload = jwtService.verify<ShareTokenPayload>(token, { secret, audience: SHARE_TOKEN_AUDIENCE });
    return payload.sub && payload.number ? payload : null;
  } catch {
    return null;
  }
}
