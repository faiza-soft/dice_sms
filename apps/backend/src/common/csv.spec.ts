import { toCsv } from './csv';

/**
 * ADR-007 — a string field an admin exports (display name, note, etc.) could
 * previously start with =, +, -, or @ and be evaluated as a formula by
 * Excel/Sheets on open. Numbers must NOT be touched: admin-payments.service.ts's
 * real CSV export legitimately contains negative amountCents/balanceAfterCents
 * (this codebase stores charges as negative), and string-neutralizing those
 * would corrupt real, already-shipping data.
 */
describe('toCsv', () => {
  it('quotes fields containing a comma, quote, or newline (RFC 4180, unchanged behavior)', () => {
    expect(toCsv(['a'], [['b,c']])).toBe('a\r\n"b,c"');
    expect(toCsv(['a'], [['say "hi"']])).toBe('a\r\n"say ""hi"""');
    expect(toCsv(['a'], [['line1\nline2']])).toBe('a\r\n"line1\nline2"');
  });

  it('renders null/undefined as empty and leaves ordinary strings untouched', () => {
    expect(toCsv(['a', 'b'], [[null, undefined]])).toBe('a,b\r\n,');
    expect(toCsv(['a'], [['hello']])).toBe('a\r\nhello');
  });

  it.each([['=SUM(A1)'], ['+1+1'], ['-2+3'], ['@SUM(A1)']])(
    'neutralizes a string value starting with %s by prefixing a single quote',
    (formula) => {
      expect(toCsv(['name'], [[formula]])).toBe(`name\r\n'${formula}`);
    },
  );

  it('still quotes a neutralized value if it also contains a comma', () => {
    expect(toCsv(['name'], [['=SUM(A1),B1']])).toBe('name\r\n"\'=SUM(A1),B1"');
  });

  it('does NOT neutralize a negative number — real financial data must round-trip unchanged', () => {
    expect(toCsv(['amountCents'], [[-500]])).toBe('amountCents\r\n-500');
    expect(toCsv(['balanceAfterCents'], [[-1234]])).toBe(
      'balanceAfterCents\r\n-1234',
    );
  });

  it('does NOT neutralize a boolean value', () => {
    expect(toCsv(['active'], [[false]])).toBe('active\r\nfalse');
  });
});
