import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthResponse } from '@freitty/contracts';
import { OAuth2Client } from 'google-auth-library';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { toUserDto } from '../users/user-dto.mapper';

interface TokenPairResult {
  response: AuthResponse;
  refreshToken: string;
}

interface AccessTokenClaims {
  sub: string;
  email: string;
  role: string;
  companyId: string;
}

@Injectable()
export class AuthService {
  private readonly googleClient: OAuth2Client;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<Env, true>,
  ) {
    this.googleClient = new OAuth2Client(this.configService.get('GOOGLE_CLIENT_ID', { infer: true }));
  }

  async loginWithGoogle(idToken: string): Promise<TokenPairResult> {
    const audience = this.configService.get('GOOGLE_CLIENT_ID', { infer: true });

    // OAuth2Client.verifyIdToken checks signature (Google JWKS), iss, aud, and exp — we never
    // read the payload unless this call succeeds, so a forged/expired/wrong-audience token
    // never reaches the user lookup below.
    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({ idToken, audience });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Google token verification failed');
    }

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Invalid Google token payload');
    }

    const user = await this.findOrCreateGoogleUser(payload.sub, payload.email);
    return this.issueTokenPair(user.id);
  }

  async devLogin(email: string): Promise<TokenPairResult> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Unknown user');
    return this.issueTokenPair(user.id);
  }

  async refresh(refreshTokenRaw: string | undefined): Promise<TokenPairResult> {
    if (!refreshTokenRaw) throw new UnauthorizedException('Missing refresh token');
    const tokenHash = hashToken(refreshTokenRaw);

    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate: revoke the presented token immediately. If it gets replayed later, the next
    // lookup finds it already revoked and rejects — that's how reuse of a stolen token is caught.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokenPair(stored.userId);
  }

  async logout(refreshTokenRaw: string): Promise<void> {
    const tokenHash = hashToken(refreshTokenRaw);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async findOrCreateGoogleUser(googleSub: string, email: string) {
    const existingBySub = await this.prisma.user.findUnique({ where: { googleSub } });
    if (existingBySub) {
      return this.prisma.user.update({
        where: { id: existingBySub.id },
        data: { lastLoginAt: new Date() },
      });
    }

    // Link-by-email: a seeded user without a bound googleSub gets bound on first Google login.
    const existingByEmail = await this.prisma.user.findUnique({ where: { email } });
    if (existingByEmail) {
      return this.prisma.user.update({
        where: { id: existingByEmail.id },
        data: { googleSub, lastLoginAt: new Date() },
      });
    }

    const company = await this.prisma.company.findFirstOrThrow();
    const shortCode = await this.nextShortCode(company.id);
    return this.prisma.user.create({
      data: {
        googleSub,
        email,
        name: email.split('@')[0] ?? email,
        shortCode,
        role: 'DISPATCHER',
        companyId: company.id,
      },
    });
  }

  private async nextShortCode(companyId: string): Promise<string> {
    const count = await this.prisma.user.count({ where: { companyId } });
    return `U${count + 1}`;
  }

  private async issueTokenPair(userId: string): Promise<TokenPairResult> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { company: true },
    });

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    } satisfies AccessTokenClaims);
    const decoded = this.jwtService.decode<{ exp: number; iat: number }>(accessToken);
    const expiresIn = decoded.exp - decoded.iat;

    const refreshToken = randomBytes(32).toString('hex');
    const refreshTtlDays = this.configService.get('REFRESH_TTL_DAYS', { infer: true });
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000),
      },
    });

    return {
      refreshToken,
      response: {
        accessToken,
        expiresIn,
        user: toUserDto(user),
      },
    };
  }
}

// Refresh tokens are stored hashed, never plaintext — the raw token exists only in the
// httpOnly cookie and this request's memory, so a DB leak alone can't be replayed.
function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}
