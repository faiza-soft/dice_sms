import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain-exception';

/**
 * Typed rental error codes — replaces the legacy API's substring-matching
 * of RentalsService's plain exception messages (see docs/CODE_REVIEW.md
 * M-3: renaming a message used to silently break the legacy contract with
 * no compile-time or test signal). Every throw site keeps its exact
 * existing message text. Built on the shared DomainException (A-1) so the
 * JSON response also carries `.code` consistently with every other
 * domain error in the codebase, not just this module's.
 */
export enum RentalErrorCode {
  UNKNOWN_SERVICE = 'UNKNOWN_SERVICE',
  LTR_NOT_AVAILABLE = 'LTR_NOT_AVAILABLE',
  MAX_PRICE_EXCEEDED = 'MAX_PRICE_EXCEEDED',
  NOT_ENOUGH_BALANCE = 'NOT_ENOUGH_BALANCE',
  NO_PROVIDER_MAPPING = 'NO_PROVIDER_MAPPING',
  NO_NUMBERS_AVAILABLE = 'NO_NUMBERS_AVAILABLE',
  TOO_MANY_ACTIVE_RENTALS = 'TOO_MANY_ACTIVE_RENTALS',
  ADMIN_CANNOT_RENT = 'ADMIN_CANNOT_RENT',
  /** dto.areaCode was set but no active provider mapped to this service declares ProviderAdapter.supportsAreaCode. */
  AREA_CODE_NOT_SUPPORTED = 'AREA_CODE_NOT_SUPPORTED',
  /** dto.providerAccountId was set but that provider isn't active, isn't mapped to this service, or its getNumber() call failed — pinned to one choice on purpose, so this never falls back to a different provider. */
  PROVIDER_NOT_AVAILABLE = 'PROVIDER_NOT_AVAILABLE',
}

export class RentalError extends DomainException<RentalErrorCode> {
  constructor(code: RentalErrorCode, message: string = code) {
    super(code, message, HttpStatus.BAD_REQUEST);
  }
}

export class RentalNotFoundError extends DomainException<RentalErrorCode> {
  constructor(code: RentalErrorCode, message: string = code) {
    super(code, message, HttpStatus.NOT_FOUND);
  }
}

/** True for any error thrown by RentalsService that carries a typed code. */
export function isRentalErrorCode(
  err: unknown,
): err is RentalError | RentalNotFoundError {
  return err instanceof RentalError || err instanceof RentalNotFoundError;
}
