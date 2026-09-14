import { toErrorMessage } from './errorMessage';

/**
 * Added alongside the fix for docs/AUDIT_FINDINGS_2026-09-13.md #3.1 —
 * Nest's default ValidationPipe returns `message` as a string[] on a
 * multi-field validation failure; every form outside mutate.ts assumed it
 * was always a single string.
 */
describe('toErrorMessage', () => {
  it('returns a single string message as-is', () => {
    expect(toErrorMessage('Invalid email or password', 'fallback')).toBe('Invalid email or password');
  });

  it('joins an array of messages with a comma', () => {
    expect(toErrorMessage(['Email must be valid', 'Password too short'], 'fallback')).toBe(
      'Email must be valid, Password too short',
    );
  });

  it('joins a single-element array without a trailing comma', () => {
    expect(toErrorMessage(['Only one thing wrong'], 'fallback')).toBe('Only one thing wrong');
  });

  it('falls back for undefined/null', () => {
    expect(toErrorMessage(undefined, 'fallback')).toBe('fallback');
    expect(toErrorMessage(null, 'fallback')).toBe('fallback');
  });

  it('falls back for an empty string', () => {
    expect(toErrorMessage('', 'fallback')).toBe('fallback');
  });

  it('falls back for a non-string, non-array value', () => {
    expect(toErrorMessage(42, 'fallback')).toBe('fallback');
  });

  it('falls back for an empty array rather than returning an empty string', () => {
    expect(toErrorMessage([], 'fallback')).toBe('fallback');
  });
});
