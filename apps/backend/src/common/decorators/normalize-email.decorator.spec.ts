import { plainToInstance } from 'class-transformer';
import { IsEmail, validateSync } from 'class-validator';
import { NormalizeEmail } from './normalize-email.decorator';

class TestDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;
}

/**
 * Regression coverage for the email-case bug: signup/login/transfer-recipient
 * lookups compared the raw value while BR-042(b) and BR-060 already treated
 * email as case-insensitive elsewhere, so "User@X.com" and "user@x.com"
 * silently behaved as two different identities except in those two checks.
 */
describe('NormalizeEmail', () => {
  it('lowercases and trims the email before validation runs', () => {
    const dto = plainToInstance(TestDto, {
      email: '  Mixed.Case@Example.COM  ',
    });

    expect(dto.email).toBe('mixed.case@example.com');
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('still rejects a genuinely invalid email after normalization', () => {
    const dto = plainToInstance(TestDto, { email: 'NOT-AN-EMAIL' });

    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('passes through non-string values untouched, leaving validation to reject them', () => {
    const dto = plainToInstance(TestDto, { email: 12345 });

    expect(dto.email).toBe(12345);
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });
});
