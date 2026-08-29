import 'reflect-metadata';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { keyForRequest, maxForRequest } from './common/rate-limit';
import { buildApiSchemaComponents } from './common/swagger/api-schemas';
import type { Env } from './config/env.schema';

async function bootstrap(): Promise<void> {
  // Fastify caps a single route parameter at 100 characters by default, which is shorter than
  // the signed share token in GET /orders/shared/:token — without this the route answers 414.
  // trustProxy is what makes `request.ip` read X-Forwarded-For, and the rate limiter keys on
  // that: behind a platform proxy every request otherwise arrives from the same socket address,
  // so the first busy visitor would spend the whole allowance on behalf of everyone else.
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ maxParamLength: 512, trustProxy: true }),
  );
  const config = app.get(ConfigService<Env, true>);

  await app.register(cookie);
  await app.register(cors, {
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    // @fastify/cors defaults to GET,HEAD,POST only, which would make the browser block the
    // draft-editing PATCH even though the route itself works.
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Production only. The ceilings guard a usage-billed deployment against unattended traffic;
  // locally they would buy nothing and cost something, since the Playwright suite signs in once
  // per spec and drives that burst straight through the auth ceiling.
  if (config.get('NODE_ENV', { infer: true }) === 'production') {
    await app.register(rateLimit, {
      global: true,
      max: maxForRequest,
      keyGenerator: keyForRequest,
      timeWindow: '1 minute',
    });
  }

  app.setGlobalPrefix('api/v1');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Freitty Client Cabinet API')
    .setDescription(
      'Every route is prefixed with `/api/v1`. All of them require a Bearer access token ' +
        'except `/auth/*`, `/health` and `GET /orders/shared/{token}`. Obtain a token from ' +
        '`POST /auth/google`; it is short-lived and renewed via `POST /auth/refresh`, which ' +
        'authenticates with the httpOnly refresh cookie rather than a header.',
    )
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .addTag('Auth', 'Sign-in, access-token renewal and sign-out')
    .addTag('Orders', 'Order lifecycle: list, board, drafts, operations, supplies, sharing')
    .addTag('Dashboard', 'Aggregated KPIs and activity series for the current company')
    .addTag('Users', 'The signed-in user')
    .addTag('Reference', 'Static pick-lists that populate order forms')
    .addTag('Health', 'Liveness probe')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  // Schemas come from the Zod contracts rather than from decorated classes, so they are
  // merged in after Nest has built the paths from the controllers.
  document.components = {
    ...document.components,
    schemas: { ...document.components?.schemas, ...buildApiSchemaComponents() },
  };
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

void bootstrap();
