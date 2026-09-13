import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain-exception';

class TestDomainError extends DomainException {
  constructor(code: string, message: string = code) {
    super(code, message, HttpStatus.BAD_REQUEST);
  }
}

/**
 * Direct coverage for the shared base every domain error (RentalError,
 * WalletError, ...) builds on (docs/CODE_REVIEW.md A-1) — the part worth
 * pinning down is exactly what reaches the client in the JSON response,
 * since AllExceptionsFilter renders `exception.getResponse()` verbatim
 * with no filter-side changes.
 */
describe('DomainException', () => {
  it('exposes the code as a public property', () => {
    const err = new TestDomainError('SOME_CODE');
    expect(err.code).toBe('SOME_CODE');
  });

  it('sets .message to the given message (defaults to the code)', () => {
    expect(new TestDomainError('SOME_CODE').message).toBe('SOME_CODE');
    expect(new TestDomainError('SOME_CODE', 'Human message').message).toBe(
      'Human message',
    );
  });

  it('renders { statusCode, code, message } via getResponse() — a superset of the usual Nest envelope', () => {
    const err = new TestDomainError('SOME_CODE', 'Human message');
    expect(err.getResponse()).toEqual({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'SOME_CODE',
      message: 'Human message',
    });
  });

  it('carries the HTTP status passed by the subclass', () => {
    class NotFoundDomainError extends DomainException {
      constructor(code: string) {
        super(code, code, HttpStatus.NOT_FOUND);
      }
    }
    const err = new NotFoundDomainError('X');
    expect(err.getStatus()).toBe(HttpStatus.NOT_FOUND);
  });
});
