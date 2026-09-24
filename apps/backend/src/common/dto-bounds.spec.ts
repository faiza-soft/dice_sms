import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignupDto } from '../auth/dto/signup.dto';
import { AdjustUserDto } from '../admin/dto/adjust-user.dto';
import { UpdateServiceDto } from '../admin/dto/update-service.dto';
import { TransferDto } from '../wallet/dto/transfer.dto';

/**
 * ADR-007 — representative coverage for the DTO-bounds hardening pass, not
 * exhaustive per-DTO coverage (the same two mechanical fixes — @MaxLength on
 * password fields, @Max on *Cents fields — were applied identically across
 * several DTOs; see the audit report for the full file list). Picks one DTO
 * from each class of fix.
 */
describe('DTO bounds', () => {
  describe('SignupDto.password — @MaxLength (argon2 CPU-exhaustion guard)', () => {
    it('rejects a password over 128 characters', async () => {
      const dto = plainToInstance(SignupDto, {
        email: 'user@example.com',
        password: 'a'.repeat(129),
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'password')).toBe(true);
    });

    it('accepts a password at the 128-character bound', async () => {
      const dto = plainToInstance(SignupDto, {
        email: 'user@example.com',
        password: 'a'.repeat(128),
      });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'password')).toHaveLength(0);
    });
  });

  describe('AdjustUserDto.balanceAdjustmentCents — @Max/@Min (Postgres Int overflow guard)', () => {
    it('rejects a value beyond the Postgres Int ceiling', async () => {
      const dto = plainToInstance(AdjustUserDto, {
        balanceAdjustmentCents: 2_147_483_648,
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'balanceAdjustmentCents')).toBe(
        true,
      );
    });

    it('accepts a value at the Postgres Int ceiling', async () => {
      const dto = plainToInstance(AdjustUserDto, {
        balanceAdjustmentCents: 2_147_483_647,
      });
      const errors = await validate(dto);
      expect(
        errors.filter((e) => e.property === 'balanceAdjustmentCents'),
      ).toHaveLength(0);
    });
  });

  describe('TransferDto.amountCents — @Max (Postgres Int overflow guard)', () => {
    it('rejects a value beyond the Postgres Int ceiling', async () => {
      const dto = plainToInstance(TransferDto, {
        toEmail: 'user@example.com',
        amountCents: 2_147_483_648,
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'amountCents')).toBe(true);
    });
  });

  /**
   * ADR-008 regression coverage — the actual bug: CreateServiceDto's
   * name/code fields had @MaxLength(200), but UpdateServiceDto's identical
   * fields had none, despite AdminServicesService.update() passing the DTO
   * straight to Prisma the same way create() does.
   */
  describe('UpdateServiceDto.name/code — @MaxLength (consistency with CreateServiceDto)', () => {
    it('rejects a name over 200 characters', async () => {
      const dto = plainToInstance(UpdateServiceDto, { name: 'a'.repeat(201) });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'name')).toBe(true);
    });

    it('rejects a code over 200 characters', async () => {
      const dto = plainToInstance(UpdateServiceDto, { code: 'a'.repeat(201) });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'code')).toBe(true);
    });

    it('accepts a name/code at the 200-character bound', async () => {
      const dto = plainToInstance(UpdateServiceDto, {
        name: 'a'.repeat(200),
        code: 'b'.repeat(200),
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });
  });
});
