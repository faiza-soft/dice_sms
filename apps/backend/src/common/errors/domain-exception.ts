import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Base for typed, code-carrying domain errors (docs/CODE_REVIEW.md A-1) —
 * callers (a legacy-surface mapper, a future frontend branch, anything that
 * needs to react to *which* business rule failed) can switch on the stable
 * `.code` instead of parsing/matching the free-text `.message`, the way
 * `legacy-api.controller.ts` used to before M-3.
 *
 * The JSON response is `{ statusCode, code, message }` — a superset of
 * Nest's usual `{ statusCode, message, error }` envelope (the `error`
 * label is dropped; nothing in this codebase reads it) rather than a
 * replacement, so nothing that already reads `.message`/`.statusCode`
 * breaks. `AllExceptionsFilter` already renders any `HttpException` via
 * `exception.getResponse()` verbatim, so no filter changes are needed to
 * get this shape onto the wire — extending `HttpException` this way is
 * sufficient on its own.
 */
export abstract class DomainException<
  TCode extends string = string,
> extends HttpException {
  protected constructor(
    public readonly code: TCode,
    message: string,
    status: HttpStatus,
  ) {
    super({ statusCode: status, code, message }, status);
  }
}
