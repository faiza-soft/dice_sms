import { formatPrice } from './format';

/**
 * First test in the frontend suite (jest.config.ts, just added) — picked
 * formatPrice as the starting point since it's the one function every
 * money display in the app goes through, and a bug here is maximally
 * visible (wrong balance/price shown to a real user).
 */
describe('formatPrice', () => {
  it('formats whole-dollar cents with two decimal places', () => {
    expect(formatPrice(1000)).toBe('$10.00');
  });

  it('formats sub-dollar cents correctly', () => {
    expect(formatPrice(45)).toBe('$0.45');
  });

  it('formats zero as $0.00', () => {
    expect(formatPrice(0)).toBe('$0.00');
  });

  it('prefixes a negative amount with a minus sign before the dollar sign, not after', () => {
    expect(formatPrice(-500)).toBe('-$5.00');
  });

  it('rounds a fractional-cent input the same way toFixed(2) does', () => {
    expect(formatPrice(1099.6)).toBe('$11.00');
  });
});
