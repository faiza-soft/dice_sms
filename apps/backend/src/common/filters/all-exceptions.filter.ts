import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { Sentry } from '../sentry';

/** Prisma error codes worth mapping to a specific HTTP status rather than falling through to a bare 500. */
const PRISMA_STATUS_MAP: Record<string, HttpStatus> = {
  P2025: HttpStatus.NOT_FOUND, // record not found (findUniqueOrThrow, update/delete on a missing row)
  P2002: HttpStatus.CONFLICT, // unique constraint violation
  P2003: HttpStatus.BAD_REQUEST, // foreign key constraint violation
};

/**
 * Global fallback so an unhandled error (a raw Prisma exception, a bug, an
 * upstream provider throwing something unexpected) never reaches the client
 * as Nest's default response — which, while it doesn't leak a stack trace,
 * also carries no consistent envelope and turns every Prisma error into an
 * opaque, unlogged 500. This filter only changes what happens for the
 * exceptions that would otherwise fall through uncaught; a controller/service
 * that already throws a deliberate HttpException (NotFoundException,
 * BadRequestException, etc.) keeps its own status and message untouched.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('UnhandledException');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const status =
        PRISMA_STATUS_MAP[exception.code] ?? HttpStatus.INTERNAL_SERVER_ERROR;
      // The Prisma error code/meta is useful for debugging but names real
      // column/table identifiers — logged internally, never in the response.
      this.logger.error(`Prisma ${exception.code}: ${exception.message}`);
      if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
        Sentry.captureException(exception);
      }
      response.status(status).json({
        statusCode: status,
        message:
          status === HttpStatus.INTERNAL_SERVER_ERROR
            ? 'Internal server error'
            : 'Request could not be processed',
      });
      return;
    }

    // Anything else is a genuine bug or an unexpected upstream failure —
    // log the full error (message + stack) for debugging, but the client
    // only ever sees a generic message, never internals.
    const err =
      exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error(err.message, err.stack);
    Sentry.captureException(err);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  }
}
