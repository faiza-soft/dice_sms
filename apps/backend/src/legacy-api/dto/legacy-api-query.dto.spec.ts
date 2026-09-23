// class-transformer's @Type() (used by max_price below) calls
// Reflect.getMetadata at class-decoration time — the real app gets this
// polyfill via NestJS's own bootstrap, but this is the first spec in the
// repo to instantiate a class-transformer-decorated DTO directly, so it
// isn't loaded implicitly under ts-jest.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LegacyApiQueryDto } from './legacy-api-query.dto';

/**
 * Covers ADR-006 — max_price previously reached RentalsService as NaN for
 * any non-numeric input (a bare Number(str) in the controller with no
 * check), and unitCostCents > NaN is always false, so a malformed value
 * silently disabled the spending cap instead of being rejected. Exercises
 * the DTO exactly as Nest's global ValidationPipe does: query params arrive
 * as strings, plainToInstance + @Type(() => Number) coerce, class-validator
 * decorators reject what doesn't hold up.
 */
describe('LegacyApiQueryDto — max_price', () => {
  async function validateMaxPrice(raw: unknown) {
    const dto = plainToInstance(LegacyApiQueryDto, {
      action: 'getNumber',
      service: 'wa',
      max_price: raw,
    });
    const errors = await validate(dto);
    return {
      dto,
      maxPriceErrors: errors.filter((e) => e.property === 'max_price'),
    };
  }

  it('is optional — omitted entirely passes', async () => {
    const dto = plainToInstance(LegacyApiQueryDto, {
      action: 'getNumber',
      service: 'wa',
    });
    const errors = await validate(dto);
    expect(errors.filter((e) => e.property === 'max_price')).toHaveLength(0);
    expect(dto.max_price).toBeUndefined();
  });

  it('accepts a whole-dollar value and coerces it to a real number', async () => {
    const { maxPriceErrors, dto } = await validateMaxPrice('100');
    expect(maxPriceErrors).toHaveLength(0);
    expect(dto.max_price).toBe(100);
  });

  it('accepts a decimal value', async () => {
    const { maxPriceErrors, dto } = await validateMaxPrice('100.50');
    expect(maxPriceErrors).toHaveLength(0);
    expect(dto.max_price).toBe(100.5);
  });

  it('rejects zero — mirrors CreateRentalDto.maxPriceCents own @IsPositive() rule', async () => {
    const { maxPriceErrors } = await validateMaxPrice('0');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });

  it('rejects a negative value', async () => {
    const { maxPriceErrors } = await validateMaxPrice('-1');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });

  it('rejects a non-numeric string instead of silently becoming NaN', async () => {
    const { maxPriceErrors } = await validateMaxPrice('abc');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });

  it('rejects the literal string "NaN"', async () => {
    const { maxPriceErrors } = await validateMaxPrice('NaN');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });

  it('rejects Infinity', async () => {
    const { maxPriceErrors } = await validateMaxPrice('Infinity');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });

  it('rejects an empty string (Number("") is 0, which then fails @IsPositive())', async () => {
    const { maxPriceErrors } = await validateMaxPrice('');
    expect(maxPriceErrors.length).toBeGreaterThan(0);
  });
});
