import { Body, Controller, HttpCode, HttpStatus, NotFoundException, Post, Req, Res } from '@nestjs/common';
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
    const result = await this.authService.refresh(this.getRefreshCookie(request));
    this.setRefreshCookie(reply, result.refreshToken);
    return result.response;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    const token = this.getRefreshCookie(request);
    if (token) await this.authService.logout(token);
    reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
  }

  private setRefreshCookie(reply: FastifyReply, token: string): void {
    reply.setCookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: this.configService.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: this.configService.get('REFRESH_TTL_DAYS', { infer: true }) * 24 * 60 * 60,
    });
  }

  private getRefreshCookie(request: FastifyRequest): string | undefined {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[REFRESH_COOKIE_NAME];
  }
}
