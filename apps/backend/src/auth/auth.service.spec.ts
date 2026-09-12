import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { OAuth2Client } from 'google-auth-library';
import { AuthService, hashApiKey } from './auth.service';

jest.mock('google-auth-library');

/**
 * Covers TESTING_STRATEGY.md §3 priority #3 (AuthService): password
 * hashing/verification, JWT issuance, the ADMIN_EMAILS role-bootstrap
 * logic, and API key hashing/lookup — plus the other highest-risk flows
 * (2FA, password reset, ban enforcement, forgotPassword's
 * email-enumeration-safety guarantee, loginWithGoogle). Real argon2
 * hashing is used throughout rather than mocked — it's fast enough for a
 * suite this size, and mocking it would mean never actually exercising the
 * hash/verify round trip this file exists to protect.
 *
 * Not covered here: the lower-risk profile/avatar/referrals-list/
 * transfersEnabled CRUD methods, consistent with §3's "everything else...
 * lower risk, thinner coverage."
 */
describe('AuthService', () => {
  let prisma: any;
  let jwt: any;
  let mail: any;
  let cloudinary: any;
  let service: AuthService;
  let mockVerifyIdToken: jest.Mock;
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = {
      ...ORIGINAL_ENV,
      ADMIN_EMAILS: '',
      GOOGLE_CLIENT_ID: 'test-google-client-id',
    };

    // OAuth2Client is constructed once, inline, as an AuthService class
    // field (`new OAuth2Client(...)`) — this has to be wired before
    // `new AuthService(...)` below, since that's what actually runs it.
    mockVerifyIdToken = jest.fn();
    (OAuth2Client as unknown as jest.Mock).mockImplementation(() => ({
      verifyIdToken: mockVerifyIdToken,
    }));

    prisma = {
      user: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      referral: {
        create: jest.fn(),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { totalEarnedCents: 0 } }),
      },
      twoFactorCode: {
        create: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      passwordResetToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      emailVerificationToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      // Mirrors both call shapes AuthService actually uses: a callback
      // (signup/loginWithGoogle, given `prisma` itself as `tx`) and an
      // array of already-invoked promises (resetPassword/verifyEmail*).
      $transaction: jest.fn((arg: unknown) =>
        Array.isArray(arg)
          ? Promise.all(arg)
          : (arg as (tx: unknown) => Promise<unknown>)(prisma),
      ),
    };
    jwt = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };
    cloudinary = { uploadImage: jest.fn() };

    service = new AuthService(prisma, jwt, mail, cloudinary);
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  describe('signup', () => {
    it('hashes the password, creates the user, and issues a session', async () => {
      prisma.user.findUnique.mockResolvedValue(null); // no existing account
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'new@example.com',
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });

      const result = await service.signup({
        email: 'new@example.com',
        password: 'supersecret',
      });

      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user).toEqual({
        id: 'user-1',
        email: 'new@example.com',
        role: 'user',
      });
      const createArgs = prisma.user.create.mock.calls[0][0].data;
      expect(createArgs.passwordHash).not.toBe('supersecret');
      expect(await argon2.verify(createArgs.passwordHash, 'supersecret')).toBe(
        true,
      );
    });

    it('rejects a duplicate email without ever hitting the database write path', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(
        service.signup({ email: 'taken@example.com', password: 'supersecret' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('skips creating a Referral row for a likely self-referral (same signup IP as the referrer)', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // no existing account with this email
        .mockResolvedValueOnce({ id: 'referrer-1', signupIp: '1.2.3.4' }); // the referral code's owner
      prisma.user.create.mockResolvedValue({
        id: 'user-2',
        email: 'new2@example.com',
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });

      await service.signup(
        {
          email: 'new2@example.com',
          password: 'supersecret',
          referralCode: 'abc123',
        },
        '1.2.3.4',
      );

      expect(prisma.referral.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('rejects an unknown email with the same generic message as a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.login({ email: 'ghost@example.com', password: 'x' }),
      ).rejects.toThrow('Invalid email or password');
    });

    it('rejects a wrong password', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
        isBanned: false,
      });

      await expect(
        service.login({ email: 'a@example.com', password: 'wrong-password' }),
      ).rejects.toThrow('Invalid email or password');
    });

    it('rejects a banned user even with the correct password', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
        isBanned: true,
      });

      await expect(
        service.login({ email: 'a@example.com', password: 'correct-password' }),
      ).rejects.toThrow('This account has been suspended');
    });

    it('issues a session on a correct password for a non-2FA account', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
        isBanned: false,
        twoFactorEnabled: false,
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });

      const result = await service.login({
        email: 'a@example.com',
        password: 'correct-password',
      });
      expect(result.accessToken).toBe('signed.jwt.token');
    });

    it('emails a 2FA code and throws TWO_FACTOR_REQUIRED instead of issuing a session, for a 2FA account', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
        isBanned: false,
        twoFactorEnabled: true,
      });

      await expect(
        service.login({ email: 'a@example.com', password: 'correct-password' }),
      ).rejects.toMatchObject({
        response: { message: 'TWO_FACTOR_REQUIRED' },
      });
      expect(mail.sendMail).toHaveBeenCalledWith(
        'a@example.com',
        expect.any(String),
        expect.any(String),
      );
    });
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

  describe('refresh', () => {
    it('rejects a banned user even with an otherwise-valid token', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        isBanned: true,
      });
      await expect(
        service.refresh({
          sub: 'user-1',
          email: 'a@example.com',
          role: 'user',
          tokenVersion: 0,
        }),
      ).rejects.toThrow('This account has been suspended');
    });

    it('re-derives role from the database rather than trusting the old token payload', async () => {
      // Token claims "user", but the account is now really an admin —
      // refresh() must reflect the current DB state, not the stale claim.
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        isBanned: false,
        role: 'admin',
        tokenVersion: 0,
        emailVerifiedAt: null,
      });

      const result = await service.refresh({
        sub: 'user-1',
        email: 'a@example.com',
        role: 'user',
        tokenVersion: 0,
      });
      expect(result.user.role).toBe('admin');
    });
  });

  describe('logout', () => {
    it('bumps tokenVersion so existing tokens stop validating', async () => {
      await service.logout('user-1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { tokenVersion: { increment: 1 } },
      });
    });
  });

  describe('API key hashing/lookup', () => {
    it('regenerateApiKey stores only the hash and returns the raw key once', async () => {
      const result = await service.regenerateApiKey('user-1');
      expect(result.apiKey).toMatch(/^odosms_[0-9a-f]{48}$/);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { apiKeyHash: hashApiKey(result.apiKey) },
      });
    });

    it('findByApiKey looks up by the hash, never the raw key', async () => {
      await service.findByApiKey('odosms_rawkeyvalue');
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { apiKeyHash: hashApiKey('odosms_rawkeyvalue') },
      });
    });
  });

  describe('role resolution (ADMIN_EMAILS break-glass bootstrap)', () => {
    it('grants admin via ADMIN_EMAILS even when User.role is "user" (case-insensitive)', async () => {
      process.env.ADMIN_EMAILS = 'Boss@Example.com, other@example.com';
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'boss@example.com',
        passwordHash: hash,
        isBanned: false,
        twoFactorEnabled: false,
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });

      const result = await service.login({
        email: 'boss@example.com',
        password: 'correct-password',
      });
      expect(result.user.role).toBe('admin');
    });

    it('does not grant admin to an email not listed in ADMIN_EMAILS', async () => {
      process.env.ADMIN_EMAILS = 'someone-else@example.com';
      const hash = await argon2.hash('correct-password');
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'nobody@example.com',
        passwordHash: hash,
        isBanned: false,
        twoFactorEnabled: false,
        tokenVersion: 0,
        emailVerifiedAt: null,
        role: 'user',
      });

      const result = await service.login({
        email: 'nobody@example.com',
        password: 'correct-password',
      });
      expect(result.user.role).toBe('user');
    });
  });

  describe('deleteAccount', () => {
    it('rejects an incorrect password without touching the account', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
      });

      await expect(
        service.deleteAccount('user-1', { password: 'wrong' }),
      ).rejects.toThrow('Incorrect password');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('soft-deletes: bans, bumps tokenVersion, tombstones the email, never hard-deletes', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
      });

      await service.deleteAccount('user-1', { password: 'correct-password' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          deletedAt: expect.any(Date),
          isBanned: true,
          tokenVersion: { increment: 1 },
          email: 'deleted_user-1_a@example.com',
        },
      });
    });
  });

  describe('loginWithGoogle', () => {
    it('rejects when GOOGLE_CLIENT_ID is unset, without ever calling verifyIdToken', async () => {
      delete process.env.GOOGLE_CLIENT_ID;
      await expect(service.loginWithGoogle({ idToken: 'x' })).rejects.toThrow(
        'Google sign-in is not configured',
      );
      expect(mockVerifyIdToken).not.toHaveBeenCalled();
    });

    it('rejects an ID token Google itself refuses to verify', async () => {
      mockVerifyIdToken.mockRejectedValue(new Error('invalid signature'));
      await expect(service.loginWithGoogle({ idToken: 'bad' })).rejects.toThrow(
        'Invalid Google credential',
      );
    });

    it('rejects a Google account with no verified email', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: 'a@example.com', email_verified: false }),
      });
      await expect(service.loginWithGoogle({ idToken: 'x' })).rejects.toThrow(
        'This Google account has no verified email',
      );
    });

    it('rejects a banned existing account', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: 'a@example.com', email_verified: true }),
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        isBanned: true,
      });

      await expect(service.loginWithGoogle({ idToken: 'x' })).rejects.toThrow(
        'This account has been suspended',
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('logs an existing, non-banned account in without creating a new user', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: 'a@example.com', email_verified: true }),
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        isBanned: false,
        tokenVersion: 0,
        emailVerifiedAt: new Date(),
        role: 'user',
      });

      const result = await service.loginWithGoogle({ idToken: 'x' });
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a new, already-email-verified account for a first-time Google sign-in', async () => {
      mockVerifyIdToken.mockResolvedValue({
        getPayload: () => ({ email: 'new@example.com', email_verified: true }),
      });
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-2',
        email: 'new@example.com',
        tokenVersion: 0,
        emailVerifiedAt: new Date(),
        role: 'user',
      });

      const result = await service.loginWithGoogle({ idToken: 'x' });

      expect(result.user).toEqual({
        id: 'user-2',
        email: 'new@example.com',
        role: 'user',
      });
      const createArgs = prisma.user.create.mock.calls[0][0].data;
      expect(createArgs.emailVerifiedAt).toBeInstanceOf(Date); // Google already verified it — no separate flow needed
      expect(createArgs.passwordHash).toBeTruthy(); // random, unusable password — Google-only account
    });
  });
});
