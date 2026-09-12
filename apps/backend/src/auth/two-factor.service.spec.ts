import { UnauthorizedException } from '@nestjs/common';
import { hashApiKey } from './auth.helpers';
import { TwoFactorService } from './two-factor.service';

describe('TwoFactorService', () => {
  let prisma: any;
  let jwt: any;
  let mail: any;
  let service: TwoFactorService;

  beforeEach(() => {
    prisma = {
      user: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
      twoFactorCode: {
        create: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    jwt = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };

    service = new TwoFactorService(prisma, jwt, mail);
  });

  describe('verifyTwoFactorLogin', () => {
    it('rejects an expired/invalid pendingToken', async () => {
      jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
      await expect(
        service.verifyTwoFactorLogin('bad-token', '123456'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects an incorrect code without consuming a valid one', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        purpose: 'pending-2fa',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        isBanned: false,
        twoFactorEnabled: true,
      });
      prisma.twoFactorCode.findFirst.mockResolvedValue({
        id: 'code-1',
        codeHash: hashApiKey('654321'),
      });

      await expect(
        service.verifyTwoFactorLogin('good-token', '111111'),
      ).rejects.toThrow('That code is incorrect or has expired');
      expect(prisma.twoFactorCode.updateMany).not.toHaveBeenCalled();
    });

    it('issues a session and marks the code used on a correct match', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        purpose: 'pending-2fa',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        isBanned: false,
        twoFactorEnabled: true,
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });
      prisma.twoFactorCode.findFirst.mockResolvedValue({
        id: 'code-1',
        codeHash: hashApiKey('654321'),
      });

      const result = await service.verifyTwoFactorLogin('good-token', '654321');
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(prisma.twoFactorCode.updateMany).toHaveBeenCalledWith({
        where: { id: 'code-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
    });

    it('rejects the second of two concurrent verify attempts with the same code (lost the usedAt claim)', async () => {
      jwt.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        purpose: 'pending-2fa',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        isBanned: false,
        twoFactorEnabled: true,
      });
      prisma.twoFactorCode.findFirst.mockResolvedValue({
        id: 'code-1',
        codeHash: hashApiKey('654321'),
      });
      // Simulates losing the race: the conditional updateMany matches zero
      // rows because the other concurrent attempt already claimed usedAt.
      prisma.twoFactorCode.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.verifyTwoFactorLogin('good-token', '654321'),
      ).rejects.toThrow('That code is incorrect or has expired');
    });
  });
});
