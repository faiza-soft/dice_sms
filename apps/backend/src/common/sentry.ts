import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';

const logger = new Logger('Sentry');

/**
 * Optional — same "degrades gracefully when unset" convention as
 * Postmark/Cloudinary/the merchant gateway (see .env.example). Without
 * SENTRY_DSN, captureException() below is a no-op and errors are still
 * fully visible in the container logs (AllExceptionsFilter/Bootstrap
 * already log everything); this only adds an aggregated, alertable copy.
 */
export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    logger.warn('SENTRY_DSN not set — error tracking disabled, logs only.');
    return;
  }
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: 0,
  });
}

export { Sentry };
