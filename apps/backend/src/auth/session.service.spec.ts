import { ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { OAuth2Client } from 'google-auth-library';
import { SessionService } from './session.service';

jest.mock('google-auth-library');

/**
 * Covers TESTING_STRATEGY.md §3 priority #3's session-issuance slice of what
 * used to be AuthService: password hashing/verification, JWT issuance,
 * ban enforcement, loginWithGoogle. Real argon2 hashing is used throughout
 * rather than mocked — it's fast enough for a suite this size, and mocking
 * it would mean never actually exercising the hash/verify round trip this
 * file exists to protect.
 */
describe('SessionService', () => {
  let prisma: any;
  let jwt: any;
  let twoFactor: any;
  let emailVerification: any;
  let service: SessionService;
  let mockVerifyIdToken: jest.Mock;
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = {
      ...ORIGINAL_ENV,
      ADMIN_EMAILS: '',
      GOOGLE_CLIENT_ID: 'test-google-client-id',
    };

    // OAuth2Client is constructed once, inline, as a SessionService class
    // field (`new OAuth2Client(...)`) — this has to be wired before
    // `new SessionService(...)` below, since that's what actually runs it.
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
      },
      referral: { create: jest.fn() },
      // signup()/loginWithGoogle() use the interactive callback form only.
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    jwt = { sign: jest.fn().mockReturnValue('signed.jwt.token') };
    twoFactor = {
      issueAndSendTwoFactorCode: jest.fn().mockResolvedValue(undefined),
      issuePendingTwoFactorToken: jest.fn().mockReturnValue('pending.token'),
    };
    emailVerification = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
    };

    service = new SessionService(prisma, jwt, twoFactor, emailVerification);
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

    it('delegates to TwoFactorService and throws TWO_FACTOR_REQUIRED instead of issuing a session, for a 2FA account', async () => {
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
      expect(twoFactor.issueAndSendTwoFactorCode).toHaveBeenCalledWith(
        'user-1',
        'a@example.com',
      );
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

  describe('changePassword', () => {
    it('rejects an incorrect current password without touching the account', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
      });

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'wrong',
          newPassword: 'new-password-123',
        }),
      ).rejects.toThrow('Current password is incorrect');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('updates the password hash, bumps tokenVersion (invalidating other sessions), and re-issues a fresh session', async () => {
      const hash = await argon2.hash('correct-password');
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        passwordHash: hash,
        role: 'user',
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        role: 'user',
        tokenVersion: 1,
        emailVerifiedAt: null,
      });

      const result = await service.changePassword('user-1', {
        currentPassword: 'correct-password',
        newPassword: 'new-password-123',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          passwordHash: expect.any(String),
          tokenVersion: { increment: 1 },
        },
      });
      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user).toEqual({
        id: 'user-1',
        email: 'a@example.com',
        role: 'user',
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
