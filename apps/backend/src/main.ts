import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { resolveCredentialsEncryptionKey } from './common/crypto/secret-cipher';
import { initSentry, Sentry } from './common/sentry';

/**
 * SECURITY_REQUIREMENTS.md §5 flagged `app.enableCors()` with no options as
 * a production blocker — it accepts every origin, so any website could make
 * authenticated-looking requests against this API from a victim's browser.
 * CORS_ORIGIN is a comma-separated allowlist; unset means "not configured"
 * and is refused outright in production rather than silently falling back
 * to wide-open, so a missing env var fails loudly instead of shipping the
 * exact gap this was meant to close.
 */
function resolveCorsOrigins(): string[] | boolean {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'CORS_ORIGIN must be set in production (see docs/SECURITY_REQUIREMENTS.md §5)',
      );
    }
    // Local/dev fallback only — matches the frontend's default dev port.
    return ['http://localhost:3001'];
  }
  return raw.split(',').map((origin) => origin.trim());
}

async function bootstrap() {
  // Before anything else, so a boot-time crash (bad DB URL, failed module
  // init, etc.) is reported too, not just request-time errors.
  initSentry();

  // rawBody: true preserves the exact request bytes on `req.rawBody`, needed
  // by WalletController's deposit webhook to verify the MerchantGatewayGateway
  // signature (HMAC over the raw payload, not the re-serialized parsed body).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Without this, SIGTERM/SIGINT (what Docker/Kubernetes send on a
  // graceful stop) never runs onModuleDestroy across the app — Prisma's
  // connection, EventsService's RabbitMQ connection, and BullMQ's workers
  // would all get hard-killed mid-request instead of shutting down cleanly.
  app.enableShutdownHooks();

  // Behind a reverse proxy (Coolify/Traefik, Nginx, ...) Express otherwise
  // sees only the proxy's own connection IP — every request looks like it
  // comes from the same address. This makes req.ip (and therefore
  // ThrottlerGuard's per-IP rate limiting) reflect the real client via
  // X-Forwarded-For, instead of every user sharing one rate-limit bucket.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.useGlobalFilters(new AllExceptionsFilter());

  // Fails loud at boot, same reasoning as JWT_SECRET below — a
  // misconfigured encryption key shouldn't surface only the first time an
  // admin tries to save a real provider credential.
  resolveCredentialsEncryptionKey(app.get(ConfigService));

  const corsOrigins = resolveCorsOrigins();
  app.enableCors({ origin: corsOrigins, credentials: true });
  new Logger('Bootstrap').log(
    `CORS restricted to: ${JSON.stringify(corsOrigins)}`,
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Publishes the full API surface (every route, DTO shape, including admin
  // endpoints) — useful in dev, but not something to expose unauthenticated
  // in production. Opt-in via ENABLE_SWAGGER for the rare case it's wanted
  // there (e.g. behind its own auth at the reverse-proxy layer).
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_SWAGGER === 'true'
  ) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('odoSMS API')
      .setDescription(
        'sms-activate-compatible SMS/OTP verification API — see docs/REQUIREMENTS.md §4',
      )
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
}
// A rejected bootstrap() with no handler here would be a silent unhandled
// promise rejection instead of a clear startup failure — a misconfigured
// CORS_ORIGIN, an unreachable database on boot, etc. should exit loudly.
bootstrap().catch((err) => {
  new Logger('Bootstrap').error(
    'Failed to start',
    err instanceof Error ? err.stack : String(err),
  );
  Sentry.captureException(err);
  process.exit(1);
});
