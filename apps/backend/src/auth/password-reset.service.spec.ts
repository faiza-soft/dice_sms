import { PasswordResetService } from './password-reset.service';

describe('PasswordResetService', () => {
  let prisma: any;
  let mail: any;
  let service: PasswordResetService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), update: jest.fn() },
      passwordResetToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      // resetPassword() uses the interactive callback form, given `prisma`
      // itself as `tx`.
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };

    service = new PasswordResetService(prisma, mail);
  });

  describe('resetPassword', () => {
    it('rejects an unknown token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(null);
      await expect(
        service.resetPassword({ token: 'nope', newPassword: 'newpassword1' }),
      ).rejects.toThrow('This reset link is invalid or has expired');
    });

    it('rejects an already-used token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'reset-1',
        userId: 'user-1',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(
        service.resetPassword({ token: 'used', newPassword: 'newpassword1' }),
      ).rejects.toThrow('This reset link is invalid or has expired');
    });

    it('rejects an expired token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'reset-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() - 60_000),
      });
      await expect(
        service.resetPassword({
          token: 'expired',
          newPassword: 'newpassword1',
        }),
      ).rejects.toThrow('This reset link is invalid or has expired');
    });

    it('updates the password hash and bumps tokenVersion on a valid token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'reset-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await service.resetPassword({
        token: 'valid',
        newPassword: 'newpassword1',
      });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({ tokenVersion: { increment: 1 } }),
        }),
      );
      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'reset-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('rejects the second of two concurrent resets with the same token (lost the usedAt claim)', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'reset-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      // Simulates losing the race: the conditional updateMany matches zero
      // rows because the other concurrent call's transaction already
      // committed usedAt first.
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.resetPassword({
          token: 'valid',
          newPassword: 'anotherpassword1',
        }),
      ).rejects.toThrow('This reset link is invalid or has expired');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword (email-enumeration safety)', () => {
    it('returns the same generic message whether or not the account exists', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      const unknownResult = await service.forgotPassword({
        email: 'ghost@example.com',
      });

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        email: 'real@example.com',
      });
      const knownResult = await service.forgotPassword({
        email: 'real@example.com',
      });

      expect(unknownResult).toEqual(knownResult);
      expect(prisma.passwordResetToken.create).toHaveBeenCalledTimes(1); // only for the real account
    });

    it('still returns the generic message even if sending the email throws', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'real@example.com',
      });
      mail.sendMail.mockRejectedValue(new Error('SMTP down'));

      await expect(
        service.forgotPassword({ email: 'real@example.com' }),
      ).resolves.toEqual({
        message:
          'If an account with that email exists, a reset link has been sent.',
      });
    });
  });
});
