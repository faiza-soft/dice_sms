import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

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
      throw new Error('CORS_ORIGIN must be set in production (see docs/SECURITY_REQUIREMENTS.md §5)');
    }
    // Local/dev fallback only — matches the frontend's default dev port.
    return ['http://localhost:3001'];
  }
  return raw.split(',').map((origin) => origin.trim());
}

async function bootstrap() {
  // rawBody: true preserves the exact request bytes on `req.rawBody`, needed
  // by WalletController's deposit webhook to verify the NOWPayments IPN
  // signature (HMAC over the raw payload, not the re-serialized parsed body).
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Without this, SIGTERM/SIGINT (what Docker/Kubernetes send on a
  // graceful stop) never runs onModuleDestroy across the app — Prisma's
  // connection, EventsService's RabbitMQ connection, and BullMQ's workers
  // would all get hard-killed mid-request instead of shutting down cleanly.
  app.enableShutdownHooks();

  app.use(helmet());

  const corsOrigins = resolveCorsOrigins();
  app.enableCors({ origin: corsOrigins, credentials: true });
  new Logger('Bootstrap').log(`CORS restricted to: ${JSON.stringify(corsOrigins)}`);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('odoSMS API')
    .setDescription('sms-activate-compatible SMS/OTP verification API — see docs/REQUIREMENTS.md §4')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
}
// A rejected bootstrap() with no handler here would be a silent unhandled
// promise rejection instead of a clear startup failure — a misconfigured
// CORS_ORIGIN, an unreachable database on boot, etc. should exit loudly.
bootstrap().catch((err) => {
  new Logger('Bootstrap').error('Failed to start', err instanceof Error ? err.stack : String(err));
  process.exit(1);
});
