import { BadRequestException, NotFoundException } from '@nestjs/common';

/**
 * Typed rental error codes — replaces the legacy API's substring-matching
 * of RentalsService's plain exception messages (see docs/CODE_REVIEW.md
 * M-3: renaming a message used to silently break the legacy contract with
 * no compile-time or test signal). Every throw site keeps its exact
 * existing message text, so the REST API's JSON error response
 * (`{statusCode, message, error}`) is byte-identical to before — only the
 * legacy controller's error mapping stops parsing free text, switching on
 * `.code` instead.
 */
export enum RentalErrorCode {
  UNKNOWN_SERVICE = 'UNKNOWN_SERVICE',
  LTR_NOT_AVAILABLE = 'LTR_NOT_AVAILABLE',
  MAX_PRICE_EXCEEDED = 'MAX_PRICE_EXCEEDED',
  NOT_ENOUGH_BALANCE = 'NOT_ENOUGH_BALANCE',
  NO_PROVIDER_MAPPING = 'NO_PROVIDER_MAPPING',
  NO_NUMBERS_AVAILABLE = 'NO_NUMBERS_AVAILABLE',
  TOO_MANY_ACTIVE_RENTALS = 'TOO_MANY_ACTIVE_RENTALS',
}

export class RentalError extends BadRequestException {
  constructor(
    public readonly code: RentalErrorCode,
    message: string = code,
  ) {
    super(message);
  }
}

export class RentalNotFoundError extends NotFoundException {
  constructor(
    public readonly code: RentalErrorCode,
    message: string = code,
  ) {
    super(message);
  }
}

/** True for any error thrown by RentalsService that carries a typed code. */
export function isRentalErrorCode(
  err: unknown,
): err is RentalError | RentalNotFoundError {
  return err instanceof RentalError || err instanceof RentalNotFoundError;
}
