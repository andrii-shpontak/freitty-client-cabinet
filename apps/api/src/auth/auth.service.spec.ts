import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.schema';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

// google-auth-library performs the actual signature/iss/aud/exp checks against Google's JWKS.
// We mock it here to control what our service does with a pass/fail verdict from that library —
// we are not re-testing Google's crypto, only our own handling of its result.
const verifyIdToken = vi.fn();
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = verifyIdToken;
  },
}));

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function buildUser(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'user-1',
    googleSub: 'google-sub-1',
    email: 'user1@freitty.demo',
    name: 'User 1',
    shortCode: 'U1',
    role: 'ADMIN',
    avatarUrl: null,
    companyId: 'company-1',
    lastLoginAt: null,
    createdAt: new Date(),
    company: { id: 'company-1', name: 'R-way Transport', createdAt: new Date() },
    ...overrides,
  };
}

describe('AuthService', () => {
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findUniqueOrThrow: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    company: { findFirstOrThrow: ReturnType<typeof vi.fn> };
    refreshToken: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: JwtService;
  let configService: ConfigService<Env, true>;
  let authService: AuthService;

  beforeEach(() => {
    verifyIdToken.mockReset();

    prisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
      },
      company: { findFirstOrThrow: vi.fn() },
      refreshToken: {
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn(),
      },
    };

    jwtService = new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '15m' } });
    configService = new ConfigService<Env, true>({
      DATABASE_URL: 'postgresql://test',
      PORT: 3001,
      JWT_SECRET: 'test-secret',
      JWT_ACCESS_TTL: '15m',
      REFRESH_TTL_DAYS: 30,
      GOOGLE_CLIENT_ID: 'test-client-id',
      AUTH_DEV_LOGIN_ENABLED: true,
      CORS_ORIGINS: 'http://localhost:5173',
      NODE_ENV: 'test',
    } as Env);

    authService = new AuthService(prisma as unknown as PrismaService, jwtService, configService);
  });

  describe('loginWithGoogle', () => {
    it('verifies the ID token, upserts the user, and issues an access + refresh pair', async () => {
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'google-sub-1', email: 'user1@freitty.demo' }),
      });
      prisma.user.findUnique.mockResolvedValueOnce(buildUser());
      prisma.user.update.mockResolvedValueOnce(buildUser());
      prisma.user.findUniqueOrThrow.mockResolvedValueOnce(buildUser());
      prisma.refreshToken.create.mockResolvedValueOnce({});

      const result = await authService.loginWithGoogle('valid-google-id-token');

      expect(verifyIdToken).toHaveBeenCalledWith({
        idToken: 'valid-google-id-token',
        audience: 'test-client-id',
      });
      expect(result.response.accessToken).toEqual(expect.any(String));
      expect(result.response.expiresIn).toBeGreaterThan(0);
      expect(result.response.user).toEqual({
        id: 'user-1',
        email: 'user1@freitty.demo',
        name: 'User 1',
        shortCode: 'U1',
        role: 'ADMIN',
        avatarUrl: null,
        companyName: 'R-way Transport',
      });

      const decoded = jwtService.decode<{ sub: string; email: string; role: string; companyId: string }>(
        result.response.accessToken,
      );
      expect(decoded).toMatchObject({
        sub: 'user-1',
        email: 'user1@freitty.demo',
        role: 'ADMIN',
        companyId: 'company-1',
      });

      // Stored refresh token must be hashed, never the raw value.
      const createCall = prisma.refreshToken.create.mock.calls.at(0)?.[0];
      expect(createCall?.data.tokenHash).toBe(hashToken(result.refreshToken));
      expect(createCall?.data.tokenHash).not.toBe(result.refreshToken);
    });

    it('binds an unbound seeded user by email when googleSub is not yet set', async () => {
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'new-google-sub', email: 'user2@freitty.demo' }),
      });
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // no user with this googleSub
        .mockResolvedValueOnce(buildUser({ id: 'user-2', googleSub: null, email: 'user2@freitty.demo' }));
      prisma.user.update.mockResolvedValueOnce(buildUser({ id: 'user-2', googleSub: 'new-google-sub' }));
      prisma.user.findUniqueOrThrow.mockResolvedValueOnce(
        buildUser({ id: 'user-2', googleSub: 'new-google-sub', email: 'user2@freitty.demo' }),
      );
      prisma.refreshToken.create.mockResolvedValueOnce({});

      await authService.loginWithGoogle('valid-google-id-token');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { googleSub: 'new-google-sub', lastLoginAt: expect.any(Date) },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a DISPATCHER when no seeded user matches googleSub or email', async () => {
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'brand-new-sub', email: 'newperson@freitty.demo' }),
      });
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      prisma.company.findFirstOrThrow.mockResolvedValueOnce({ id: 'company-1', name: 'R-way Transport' });
      prisma.user.count.mockResolvedValueOnce(6);
      const created = buildUser({ id: 'user-7', googleSub: 'brand-new-sub', email: 'newperson@freitty.demo', role: 'DISPATCHER', shortCode: 'U7' });
      prisma.user.create.mockResolvedValueOnce(created);
      prisma.user.findUniqueOrThrow.mockResolvedValueOnce(created);
      prisma.refreshToken.create.mockResolvedValueOnce({});

      const result = await authService.loginWithGoogle('valid-google-id-token');

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          googleSub: 'brand-new-sub',
          email: 'newperson@freitty.demo',
          role: 'DISPATCHER',
          shortCode: 'U7',
          companyId: 'company-1',
        }),
      });
      expect(result.response.user.role).toBe('DISPATCHER');
    });

    it('rejects a token with the wrong audience', async () => {
      verifyIdToken.mockRejectedValue(new Error('Wrong recipient, payload audience != requiredAudience'));

      await expect(authService.loginWithGoogle('wrong-aud-token')).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects an expired token', async () => {
      verifyIdToken.mockRejectedValue(new Error('Token used too late'));

      await expect(authService.loginWithGoogle('expired-token')).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a token with a bad signature', async () => {
      verifyIdToken.mockRejectedValue(new Error('Invalid token signature'));

      await expect(authService.loginWithGoogle('bad-signature-token')).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a verified token whose payload is missing sub/email', async () => {
      verifyIdToken.mockResolvedValue({ getPayload: () => ({}) });

      await expect(authService.loginWithGoogle('token-missing-claims')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('rotates: revokes the presented token and issues a new pair', async () => {
      const rawToken = 'a'.repeat(64);
      const tokenHash = hashToken(rawToken);
      prisma.refreshToken.findUnique.mockResolvedValueOnce({
        id: 'rt-1',
        userId: 'user-1',
        tokenHash,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        revokedAt: null,
      });
      prisma.refreshToken.update.mockResolvedValueOnce({});
      prisma.user.findUniqueOrThrow.mockResolvedValueOnce(buildUser());
      prisma.refreshToken.create.mockResolvedValueOnce({});

      const result = await authService.refresh(rawToken);

      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt-1' },
        data: { revokedAt: expect.any(Date) },
      });
      expect(result.refreshToken).not.toBe(rawToken);
    });

    it('rejects a revoked (reused) refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValueOnce({
        id: 'rt-1',
        userId: 'user-1',
        tokenHash: hashToken('reused-token'),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        revokedAt: new Date(),
      });

      await expect(authService.refresh('reused-token')).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.update).not.toHaveBeenCalled();
    });

    it('rejects an expired refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValueOnce({
        id: 'rt-1',
        userId: 'user-1',
        tokenHash: hashToken('expired-token'),
        expiresAt: new Date(Date.now() - 1000),
        revokedAt: null,
      });

      await expect(authService.refresh('expired-token')).rejects.toThrow(UnauthorizedException);
    });

    it('rejects when no refresh token is presented', async () => {
      await expect(authService.refresh(undefined)).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
    });

    it('rejects an unknown refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValueOnce(null);

      await expect(authService.refresh('unknown-token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('revokes the matching non-revoked refresh token row', async () => {
      prisma.refreshToken.updateMany.mockResolvedValueOnce({ count: 1 });

      await authService.logout('some-raw-token');

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: hashToken('some-raw-token'), revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });
});
