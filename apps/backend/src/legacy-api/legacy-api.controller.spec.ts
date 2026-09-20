import { NotFoundException } from '@nestjs/common';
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

    it('returns a plain BAD_SERVICE (not a thrown exception) when service is missing entirely', async () => {
      const controller = makeController(async () => {
        throw new Error('create() should never be reached');
      });
      const result = await controller.handle(user, { action: 'getNumber' });
      expect(result).toBe('BAD_SERVICE');
    });
  });

  describe('setStatus', () => {
    function makeStatusController(overrides: {
      cancel?: () => Promise<unknown>;
      finish?: () => Promise<unknown>;
    }) {
      const rentalsService = {
        cancel: jest.fn(overrides.cancel ?? (async () => undefined)),
        finish: jest.fn(overrides.finish ?? (async () => undefined)),
      } as any;
      const servicesService = {} as any;
      return new LegacyApiController(rentalsService, servicesService);
    }

    it('status=8 cancels and returns ACCESS_CANCEL on success', async () => {
      const controller = makeStatusController({});
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'rental-1',
        status: '8',
      });
      expect(result).toBe('ACCESS_CANCEL');
    });

    it('status=8 returns BAD_ID for an id that is not one of the caller\'s rentals', async () => {
      const controller = makeStatusController({
        cancel: async () => {
          throw new NotFoundException('Rental not found');
        },
      });
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'not-mine',
        status: '8',
      });
      expect(result).toBe('BAD_ID');
    });

    it('status=8 returns ACCESS_READY when the rental exists but is not cancellable', async () => {
      const controller = makeStatusController({
        cancel: async () => {
          throw new Error('ACCESS_READY');
        },
      });
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'rental-1',
        status: '8',
      });
      expect(result).toBe('ACCESS_READY');
    });

    it('status=6 finishes the rental and returns ACCESS_ACTIVATION on success', async () => {
      const controller = makeStatusController({});
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'rental-1',
        status: '6',
      });
      expect(result).toBe('ACCESS_ACTIVATION');
    });

    it('status=6 returns BAD_ID for an id that is not one of the caller\'s rentals', async () => {
      const controller = makeStatusController({
        finish: async () => {
          throw new NotFoundException('Rental not found');
        },
      });
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'not-mine',
        status: '6',
      });
      expect(result).toBe('BAD_ID');
    });

    it('an unrecognized status returns BAD_STATUS', async () => {
      const controller = makeStatusController({});
      const result = await controller.handle(user, {
        action: 'setStatus',
        id: 'rental-1',
        status: '99',
      });
      expect(result).toBe('BAD_STATUS');
    });
  });
});
