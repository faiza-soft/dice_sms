import { EmailVerificationService } from './email-verification.service';

/**
 * ADR-007 — verifyEmail()/verifyEmailByCode() previously updated the token
 * row and the user row as two separate items in a transaction array, with
 * the "already used?" check done as a plain read beforehand — two
 * concurrent requests with the same still-valid token/code could both pass
 * that read before either write committed. Now uses the same conditional-
 * updateMany claim idiom as password-reset.service.ts's resetPassword() and
 * two-factor.service.ts's consumeTwoFactorCode().
 */
describe('EmailVerificationService', () => {
  let prisma: any;
  let mail: any;
  let service: EmailVerificationService;

  beforeEach(() => {
    prisma = {
      user: { update: jest.fn(), findUniqueOrThrow: jest.fn() },
      emailVerificationToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };
    service = new EmailVerificationService(prisma, mail);
  });

  describe('verifyEmail (link/token)', () => {
    const record = {
      id: 'token-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };

    it('rejects an unknown token', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue(null);
      await expect(service.verifyEmail({ token: 'nope' })).rejects.toThrow(
        'This verification link is invalid or has expired',
      );
    });

    it('rejects an already-used token', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue({
        ...record,
        usedAt: new Date(),
      });
      await expect(service.verifyEmail({ token: 'used' })).rejects.toThrow(
        'This verification link is invalid or has expired',
      );
    });

    it('rejects an expired token', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue({
        ...record,
        expiresAt: new Date(Date.now() - 60_000),
      });
      await expect(service.verifyEmail({ token: 'expired' })).rejects.toThrow(
        'This verification link is invalid or has expired',
      );
    });

    it('claims the token and marks the user verified on success', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue(record);

      await service.verifyEmail({ token: 'valid' });

      expect(prisma.emailVerificationToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'token-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { emailVerifiedAt: expect.any(Date) },
      });
    });

    it('rejects the second of two concurrent verifications with the same link (lost the usedAt claim)', async () => {
      prisma.emailVerificationToken.findUnique.mockResolvedValue(record);
      prisma.emailVerificationToken.updateMany.mockResolvedValue({
        count: 0,
      });

      await expect(service.verifyEmail({ token: 'valid' })).rejects.toThrow(
        'This verification link is invalid or has expired',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('verifyEmailByCode', () => {
    const record = {
      id: 'token-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };

    it('rejects when no matching unused/unexpired code exists', async () => {
      prisma.emailVerificationToken.findFirst.mockResolvedValue(null);
      await expect(
        service.verifyEmailByCode('user-1', '000000'),
      ).rejects.toThrow('That code is incorrect or has expired');
    });

    it('claims the token and marks the user verified on success', async () => {
      prisma.emailVerificationToken.findFirst.mockResolvedValue(record);

      await service.verifyEmailByCode('user-1', '123456');

      expect(prisma.emailVerificationToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'token-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { emailVerifiedAt: expect.any(Date) },
      });
    });

    it('rejects the second of two concurrent verifications with the same code (lost the usedAt claim)', async () => {
      prisma.emailVerificationToken.findFirst.mockResolvedValue(record);
      prisma.emailVerificationToken.updateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        service.verifyEmailByCode('user-1', '123456'),
      ).rejects.toThrow('That code is incorrect or has expired');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
