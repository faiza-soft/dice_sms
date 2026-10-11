import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateRentalDto } from './create-rental.dto';

/**
 * areaCode/carrier/countryCode are forwarded verbatim into live provider API
 * calls (sms-man's country_id, durianrcs's cuy, getatext's area_codes/
 * carrier, tellabot's areacode) — previously constrained only by @IsString(),
 * with no length limit before reaching the upstream wholesale provider.
 */
describe('CreateRentalDto — areaCode/carrier/countryCode length', () => {
  async function validateField(field: string, value: unknown) {
    const dto = plainToInstance(CreateRentalDto, {
      serviceCode: 'wa',
      [field]: value,
    });
    const errors = await validate(dto);
    return errors.filter((e) => e.property === field);
  }

  it.each(['areaCode', 'carrier', 'countryCode'])(
    'rejects a %s longer than 32 characters',
    async (field) => {
      const errors = await validateField(field, 'x'.repeat(33));
      expect(errors.length).toBeGreaterThan(0);
    },
  );

  it.each(['areaCode', 'carrier', 'countryCode'])(
    'accepts a normal %s value',
    async (field) => {
      const errors = await validateField(field, '415');
      expect(errors).toHaveLength(0);
    },
  );
});
