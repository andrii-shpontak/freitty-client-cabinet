import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { SHARE_TOKEN_AUDIENCE, signShareToken, verifyShareToken } from './order-share-token';

const SECRET = 'share-token-test-secret';

describe('order share token', () => {
  const jwtService = new JwtService({ secret: SECRET });

  it('round-trips the order it was minted for', () => {
    const token = signShareToken(jwtService, SECRET, 'FR001383', 'order-id-1');
    expect(verifyShareToken(jwtService, SECRET, token)).toMatchObject({ sub: 'order-id-1', number: 'FR001383' });
  });

  it('rejects a token signed with a different secret', () => {
    const foreign = new JwtService({ secret: 'other-secret' }).sign(
      { sub: 'order-id-1', number: 'FR001383' },
      { audience: SHARE_TOKEN_AUDIENCE, expiresIn: 3600 },
    );
    expect(verifyShareToken(jwtService, SECRET, foreign)).toBeNull();
  });

  it('rejects an expired token', () => {
    const expired = jwtService.sign(
      { sub: 'order-id-1', number: 'FR001383' },
      { secret: SECRET, audience: SHARE_TOKEN_AUDIENCE, expiresIn: -60 },
    );
    expect(verifyShareToken(jwtService, SECRET, expired)).toBeNull();
  });

  it('rejects an access token replayed as a share token', () => {
    const accessToken = jwtService.sign(
      { sub: 'user-1', email: 'u1@freitty.demo', role: 'ADMIN', companyId: 'company-1' },
      { secret: SECRET, expiresIn: '15m' },
    );
    expect(verifyShareToken(jwtService, SECRET, accessToken)).toBeNull();
  });

  it('rejects garbage', () => {
    expect(verifyShareToken(jwtService, SECRET, 'not-a-token')).toBeNull();
  });
});
