import { User } from '@prisma/client';
import { LegacyApiController } from './legacy-api.controller';
import {
  RentalError,
  RentalErrorCode,
  RentalNotFoundError,
} from '../rentals/rental-error';

/**
 * First spec for this controller — added alongside the M-3 fix
 * (docs/CODE_REVIEW.md) it exists to cover: mapRentalError() used to
 * substring-match RentalsService's exception *message*, so renaming a
 * message there silently broke this sms-activate-compatible contract with
 * no signal. It now switches on RentalsService's typed RentalErrorCode
 * instead — these tests are exactly the "compile-time or test signal" the
 * finding said was missing.
 */
describe('LegacyApiController', () => {
  const user = { id: 'user-1', balanceCents: 1000 } as User;

  function makeController(createImpl: () => Promise<unknown>) {
    const rentalsService = { create: jest.fn(createImpl) } as any;
    const servicesService = {} as any;
    return new LegacyApiController(rentalsService, servicesService);
  }

  describe('getNumber error mapping', () => {
    const cases: [RentalErrorCode | 'not-a-rental-error', string][] = [
      [RentalErrorCode.MAX_PRICE_EXCEEDED, 'MAX_PRICE_EXCEEDED'],
      [RentalErrorCode.NOT_ENOUGH_BALANCE, 'NO_BALANCE'],
      [RentalErrorCode.TOO_MANY_ACTIVE_RENTALS, 'TOO_MANY_ACTIVE_RENTALS'],
      [RentalErrorCode.UNKNOWN_SERVICE, 'BAD_SERVICE'],
      // Codes with no dedicated legacy string, and any non-rental error,
      // all fall back to the same generic response as before.
      [RentalErrorCode.LTR_NOT_AVAILABLE, 'NO_NUMBERS'],
      [RentalErrorCode.NO_PROVIDER_MAPPING, 'NO_NUMBERS'],
      [RentalErrorCode.NO_NUMBERS_AVAILABLE, 'NO_NUMBERS'],
      ['not-a-rental-error', 'NO_NUMBERS'],
    ];

    it.each(cases)('maps %s to %s', async (code, expected) => {
      const controller = makeController(async () => {
        if (code === 'not-a-rental-error') {
          throw new Error('some unrelated failure');
        }
        throw code === RentalErrorCode.UNKNOWN_SERVICE
          ? new RentalNotFoundError(code)
          : new RentalError(code);
      });

      const result = await controller.handle(user, {
        action: 'getNumber',
        service: 'wa',
      });
      expect(result).toBe(expected);
    });

    it('returns ACCESS_NUMBER on success', async () => {
      const controller = makeController(async () => ({
        id: 'rental-1',
        phoneNumber: '15005550006',
      }));
      const result = await controller.handle(user, {
        action: 'getNumber',
        service: 'wa',
      });
      expect(result).toBe('ACCESS_NUMBER:rental-1:15005550006');
    });
  });
});
