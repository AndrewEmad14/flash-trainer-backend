import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { validationExceptionFactory } from './common/pipes/validation-exception.factory';
import { AppConfigService } from './config/app-config.service';

/** Every JSON API route lives under this prefix (constitution §III.5). */
export const API_PREFIX = 'api/v1';

/**
 * Tells Express how many reverse proxies sit in front of the app (research D8). With `hops`
 * proxies, `req.ip` (and so the per-IP rate limit) is the address `hops` steps back along
 * `X-Forwarded-For`, counted from the right: entries further left were written by the client
 * and are never read. With `0` nothing is trusted and the header is ignored.
 *
 * @param app - The Nest Express application.
 * @param hops - The number of trusted proxies (`TRUST_PROXY_HOPS`).
 */
export function applyTrustProxy(app: NestExpressApplication, hops: number): void {
  app.set('trust proxy', hops > 0 ? hops : false);
}

/**
 * Applies the cross-cutting HTTP setup the constitution requires. Shared by `main.ts`,
 * the e2e tests and the OpenAPI script, so all three behave the same.
 *
 * @param app - The Nest application, before `listen()`/`init()`.
 */
export function setupApp(app: NestExpressApplication): void {
  const config = app.get(AppConfigService);

  app.useLogger(app.get(Logger));
  applyTrustProxy(app, config.trustProxyHops);
  app.setGlobalPrefix(API_PREFIX);
  // Swagger UI needs inline scripts. It is only ever enabled outside production (validateEnv).
  app.use(helmet({ contentSecurityPolicy: config.swaggerEnabled ? false : undefined }));
  app.enableCors({ origin: config.corsOrigins.length > 0 ? config.corsOrigins : false });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
}
