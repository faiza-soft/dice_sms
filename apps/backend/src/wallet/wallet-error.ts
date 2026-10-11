import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain-exception';

/**
 * Typed wallet error codes (docs/CODE_REVIEW.md A-1) — the same
 * DomainException-based convention introduced for rentals in M-3/rental-error.ts,
 * applied to WalletService's own bare-string errors. Every throw site keeps
 * its exact existing message text.
 */
export enum WalletErrorCode {
  TRANSFERS_DISABLED = 'TRANSFERS_DISABLED',
  CANNOT_TRANSFER_TO_SELF = 'CANNOT_TRANSFER_TO_SELF',
  NOT_ENOUGH_BALANCE = 'NOT_ENOUGH_BALANCE',
  RECIPIENT_NOT_FOUND = 'RECIPIENT_NOT_FOUND',
  DUPLICATE_DEPOSIT_ATTEMPT = 'DUPLICATE_DEPOSIT_ATTEMPT',
  DUPLICATE_TRANSFER_ATTEMPT = 'DUPLICATE_TRANSFER_ATTEMPT',
}

export class WalletError extends DomainException<WalletErrorCode> {
  constructor(code: WalletErrorCode, message: string = code) {
    super(code, message, HttpStatus.BAD_REQUEST);
  }
}

export class WalletNotFoundError extends DomainException<WalletErrorCode> {
  constructor(code: WalletErrorCode, message: string = code) {
    super(code, message, HttpStatus.NOT_FOUND);
  }
}
