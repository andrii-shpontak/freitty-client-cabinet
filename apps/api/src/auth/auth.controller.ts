import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AuthResponse,
  type DevLoginInput,
  devLoginInputSchema,
  type GoogleLoginInput,
  googleLoginInputSchema,
} from '@freitty/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Public } from '../common/decorators/public.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { Env } from '../config/env.schema';
import { AuthService } from './auth.service';

const REFRESH_COOKIE_NAME = 'freitty_refresh_token';

@Controller('auth')
@Public()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  @Post('google')
  async googleLogin(
    @Body(new ZodValidationPipe(googleLoginInputSchema)) body: GoogleLoginInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthResponse> {
    const result = await this.authService.loginWithGoogle(body.idToken);
    this.setRefreshCookie(reply, result.refreshToken);
    return result.response;
  }

  // Guarded by AUTH_DEV_LOGIN_ENABLED because no Google client ID is available in this
  // environment; Google verification above is fully implemented and remains the primary path.
  @Post('dev-login')
  async devLogin(
    @Body(new ZodValidationPipe(devLoginInputSchema)) body: DevLoginInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthResponse> {
    if (!this.configService.get('AUTH_DEV_LOGIN_ENABLED', { infer: true })) {
      throw new NotFoundException();
    }
    const result = await this.authService.devLogin(body.email);
    this.setRefreshCookie(reply, result.refreshToken);
    return result.response;
  }

  @Post('refresh')
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthResponse> {
    this.assertTrustedOrigin(request);
    const result = await this.authService.refresh(this.getRefreshCookie(request));
    this.setRefreshCookie(reply, result.refreshToken);
    return result.response;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    this.assertTrustedOrigin(request);
    const token = this.getRefreshCookie(request);
    if (token) await this.authService.logout(token);
    reply.clearCookie(REFRESH_COOKIE_NAME, this.refreshCookieOptions());
  }

  private setRefreshCookie(reply: FastifyReply, token: string): void {
    reply.setCookie(REFRESH_COOKIE_NAME, token, {
      ...this.refreshCookieOptions(),
      maxAge: this.configService.get('REFRESH_TTL_DAYS', { infer: true }) * 24 * 60 * 60,
    });
  }

  // clearCookie only removes a cookie whose name, path and SameSite match the one that was
  // set, so logout has to build its attributes from the same place setRefreshCookie does.
  private refreshCookieOptions() {
    const sameSite = this.configService.get('COOKIE_SAMESITE', { infer: true });
    return {
      httpOnly: true,
      // Browsers drop a SameSite=None cookie unless it is also Secure, whatever NODE_ENV says.
      secure: sameSite === 'none' || this.configService.get('NODE_ENV', { infer: true }) === 'production',
      sameSite,
      path: '/',
    };
  }

  // Replaces the CSRF protection SameSite=lax was giving refresh and logout, the only two
  // routes the cookie alone authenticates: every other one needs a Bearer token no
  // third-party site can set. A browser always sends Origin on a cross-site POST; curl and
  // the test suite send none, hence the pass-through.
  private assertTrustedOrigin(request: FastifyRequest): void {
    if (this.configService.get('COOKIE_SAMESITE', { infer: true }) !== 'none') return;
    const origin = request.headers.origin;
    if (!origin) return;
    const allowed = this.configService
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((entry) => entry.trim());
    if (!allowed.includes(origin)) throw new ForbiddenException('Untrusted origin');
  }

  private getRefreshCookie(request: FastifyRequest): string | undefined {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[REFRESH_COOKIE_NAME];
  }
}
