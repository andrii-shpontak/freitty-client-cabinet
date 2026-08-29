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
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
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
import {
  ApiErrorResponse,
  ApiValidationErrorResponse,
  ApiZodBody,
  ApiZodResponse,
} from '../common/swagger/api-zod.decorators';
import type { Env } from '../config/env.schema';
import { AuthService } from './auth.service';

const REFRESH_COOKIE_NAME = 'freitty_refresh_token';

@ApiTags('Auth')
@Controller('auth')
@Public()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  @Post('google')
  @ApiOperation({
    summary: 'Exchange a Google ID token for an access token',
    description:
      'Also sets the httpOnly `freitty_refresh_token` cookie alongside the JSON access token.',
  })
  @ApiZodBody('GoogleLoginInput')
  @ApiZodResponse({
    status: 201,
    schema: 'AuthResponse',
    description: 'Access token, its lifetime in seconds, and the signed-in user.',
  })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(401, 'Google ID token failed verification or carried no sub/email.')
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
  @ApiOperation({
    summary: 'Sign in as an existing user by email, without Google',
    description:
      'Non-production escape hatch behind `AUTH_DEV_LOGIN_ENABLED`; answers 404 when that flag ' +
      'is off. Sets the httpOnly `freitty_refresh_token` cookie alongside the JSON access token.',
  })
  @ApiZodBody('DevLoginInput')
  @ApiZodResponse({
    status: 201,
    schema: 'AuthResponse',
    description: 'Access token, its lifetime in seconds, and the signed-in user.',
  })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(401, 'No user exists with that email.')
  @ApiErrorResponse(404, 'Dev login is disabled in this environment.')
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
  @ApiOperation({
    summary: 'Rotate the refresh cookie and issue a new access token',
    description:
      'Authenticates with the httpOnly `freitty_refresh_token` cookie rather than a Bearer ' +
      'header, and replaces that cookie with a fresh one. A request whose `Origin` is not in ' +
      '`CORS_ORIGINS` is rejected with 403.',
  })
  @ApiZodResponse({
    status: 201,
    schema: 'AuthResponse',
    description: 'A new access token; the rotated refresh cookie is set on the response.',
  })
  @ApiErrorResponse(401, 'Refresh cookie missing, unknown, revoked or expired.')
  @ApiErrorResponse(403, 'Origin is not one of CORS_ORIGINS.')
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
  @ApiOperation({
    summary: 'Revoke the refresh token and clear its cookie',
    description:
      'Authenticates with the httpOnly `freitty_refresh_token` cookie. A request whose `Origin` ' +
      'is not in `CORS_ORIGINS` is rejected with 403.',
  })
  @ApiNoContentResponse({ description: 'Refresh token revoked and the cookie cleared.' })
  @ApiErrorResponse(403, 'Origin is not one of CORS_ORIGINS.')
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
    if (!this.configService.get('CORS_ORIGINS', { infer: true }).includes(origin)) {
      throw new ForbiddenException('Untrusted origin');
    }
  }

  private getRefreshCookie(request: FastifyRequest): string | undefined {
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[REFRESH_COOKIE_NAME];
  }
}
