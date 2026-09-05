import { BadRequestException, ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomInt } from 'crypto';
import { OTP } from 'otplib';
import { OAuth2Client } from 'google-auth-library';
import type { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { CloudinaryService } from '../uploads/cloudinary.service';
import { DisableTwoFactorDto } from './dto/disable-two-factor.dto';
import { EnableTwoFactorDto } from './dto/enable-two-factor.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { SignupDto } from './dto/signup.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
// ±30s tolerance for ordinary clock drift between the server and the
// authenticator app — RFC 6238 explicitly recommends allowing some skew.
const TOTP_EPOCH_TOLERANCE_S = 30;

const totp = new OTP({ strategy: 'totp' });

export function hashApiKey(rawKey: string): string {
  // API keys are high-entropy random tokens, not user-chosen passwords, so a
  // fast deterministic hash (for an O(1) unique-index lookup by hash) is the
  // right tool here — argon2 is for passwords, not for this.
  return createHash('sha256').update(rawKey).digest('hex');
}

/**
 * Short referral code people can actually read out or type by hand — 8
 * uppercase hex characters (e.g. "A3F92B7C"). Uppercase hex has no O/I/L,
 * so it can't be misread as 0/1, which matters now that the signup form
 * offers a code input rather than only accepting ?ref= links.
 */
export function generateReferralCode(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

/**
 * The 6-digit code emailed alongside the verification link. Kept numeric and
 * short because it exists to be read off a phone and typed — the link is the
 * high-entropy path; this one leans on being single-use, 24-hour-lived,
 * scoped to one signed-in account, and rate-limited at the endpoint.
 */
export function generateVerificationCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export type UserRole = 'user' | 'staff' | 'admin';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  /// Must match the User row's current tokenVersion or the token is treated
  /// as revoked — see JwtStrategy.validate(). Bumped by logout() and
  /// deleteAccount() so a stolen/old token stops working immediately instead
  /// of staying valid until its natural 7-day expiry.
  tokenVersion: number;
  /// Lets proxy.ts keep unverified accounts out of the client area without a
  /// backend round-trip on every navigation. Optional because tokens issued
  /// before this claim existed are still valid for up to 7 days — proxy.ts
  /// treats a missing value as "unknown" and lets the request through rather
  /// than bouncing everyone who is already signed in.
  emailVerified?: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  // Verifies the ID token's signature/audience against Google's own keys —
  // undefined GOOGLE_CLIENT_ID is fine here, loginWithGoogle() checks for
  // that itself before ever calling verifyIdToken.
  private readonly googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  /**
   * Resolves a referral code to the account that owns it, and decides
   * whether the pairing looks like self-referral. Shared by signup() and
   * loginWithGoogle()'s account-creation path so the two can't drift —
   * before this, Google signups silently dropped referrals entirely.
   *
   * Codes are matched case-insensitively (they're stored uppercase): people
   * type them by hand into the signup form now, and "a3f92b7c" is the same
   * code as "A3F92B7C" to everyone except a database.
   *
   * An unknown code resolves to no referrer rather than an error — a typo
   * should never block someone from creating an account. The signup form
   * validates the code live (GET /auth/referral-code/validate) so it's
   * caught before submit rather than silently discarded here.
   */
  private async resolveReferral(
    referralCode: string | undefined,
    clientIp: string | undefined,
  ): Promise<{ referredBy: User | null; isLikelySelfReferral: boolean }> {
    const code = referralCode?.trim().toUpperCase();
    const referredBy = code
      ? await this.prisma.user.findUnique({ where: { referralCode: code } })
      : null;

    // Self-referral guard (MASTER_PLAN's "self-referral abuse-ban", never
    // built until now): a referrer signing themselves up again under a
    // second email to farm 5% commission off their own spend shares the
    // same signup IP with their original account. clientIp comes from the
    // frontend's X-Client-IP header (see auth.controller.ts) — it's
    // deliberately not read from the request socket here, since every
    // browser signup is proxied through the Next.js server and would
    // otherwise look identical (the frontend's own IP) for every user.
    // Best-effort by design: shared networks (offices, NAT, VPNs) produce
    // false positives, and clientIp is simply absent for anything that
    // didn't come through that proxy hop — either way this only ever
    // skips awarding commission, never blocks the signup itself.
    const isLikelySelfReferral = !!(referredBy && clientIp && referredBy.signupIp === clientIp);
    if (isLikelySelfReferral) {
      this.logger.warn(
        `Referral code ${code} matched referrer ${referredBy!.id}'s own signup IP — skipping Referral creation (likely self-referral)`,
      );
    }

    return { referredBy, isLikelySelfReferral };
  }

  /** True when this code belongs to a real, active account — powers the signup form's live check. */
  async validateReferralCode(code: string): Promise<{ valid: boolean }> {
    const referrer = await this.prisma.user.findUnique({
      where: { referralCode: code.trim().toUpperCase() },
    });
    // Deliberately returns nothing but a boolean: who owns a given code is
    // not something an unauthenticated caller should be able to enumerate.
    return { valid: !!referrer && !referrer.deletedAt && !referrer.isBanned };
  }

  async signup(dto: SignupDto, clientIp?: string) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const { referredBy, isLikelySelfReferral } = await this.resolveReferral(
      dto.referralCode,
      clientIp,
    );

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          referralCode: generateReferralCode(),
          referredById: referredBy?.id,
          signupIp: clientIp,
        },
      });

      // The Referral row is what admin-referrals.service.ts and
      // rental-polling.processor.ts's commission crediting both read —
      // referredById alone (set above) isn't enough on its own. Withheld
      // entirely (not just uncredited later) when isLikelySelfReferral,
      // so there's never a Referral row to pay commission against.
      if (referredBy && !isLikelySelfReferral) {
        await tx.referral.create({
          data: { referrerId: referredBy.id, referredId: created.id },
        });
      }

      return created;
    });

    // Best-effort — a verification email failing to send shouldn't block
    // signup itself (matches forgotPassword's mail.sendMail usage elsewhere,
    // and the "verification is not required for basic usage" scoping
    // decision — see docs C-XX on email verification). Logged, not silently
    // swallowed — a real SMTP failure (bad credentials, quota, outage)
    // should be visible somewhere, even though it never blocks the signup
    // response itself.
    this.sendVerificationEmail(user.id, user.email).catch((err) => {
      this.logger.warn(`Failed to send verification email to ${user.email}: ${err}`);
    });

    return this.issueSession(user, this.roleOf(user));
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.isBanned) {
      throw new UnauthorizedException('This account has been suspended');
    }

    if (user.twoFactorEnabled) {
      if (!dto.code) {
        throw new UnauthorizedException('TWO_FACTOR_REQUIRED');
      }
      if (!user.twoFactorSecret) {
        throw new UnauthorizedException('Invalid two-factor code');
      }
      const result = await totp.verify({
        secret: user.twoFactorSecret,
        token: dto.code,
        epochTolerance: TOTP_EPOCH_TOLERANCE_S,
      });
      if (!result.valid) {
        throw new UnauthorizedException('Invalid two-factor code');
      }
    }

    return this.issueSession(user, this.roleOf(user));
  }

  /**
   * Verifies a Google Identity Services ID token server-side and either logs
   * in the matching account or creates one — Google has already confirmed
   * the email, so there's no separate verification step. An account created
   * this way gets a random, never-shared password hash (the column is
   * required) so it can only ever be signed into via Google.
   *
   * A referral code only ever applies on the create branch — signing an
   * existing account in with Google is a login, not a signup, so a code
   * passed alongside it is ignored rather than retroactively attributing
   * an established account to a referrer.
   */
  async loginWithGoogle(dto: GoogleLoginDto, clientIp?: string) {
    if (!process.env.GOOGLE_CLIENT_ID) {
      throw new UnauthorizedException('Google sign-in is not configured');
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid Google credential');
    }
    if (!payload?.email || !payload.email_verified) {
      throw new UnauthorizedException('This Google account has no verified email');
    }

    let user = await this.prisma.user.findUnique({ where: { email: payload.email } });
    if (user) {
      if (user.isBanned) {
        throw new UnauthorizedException('This account has been suspended');
      }
    } else {
      const passwordHash = await argon2.hash(randomBytes(32).toString('hex'));
      const { referredBy, isLikelySelfReferral } = await this.resolveReferral(
        dto.referralCode,
        clientIp,
      );

      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: payload!.email!,
            passwordHash,
            emailVerifiedAt: new Date(),
            referralCode: generateReferralCode(),
            referredById: referredBy?.id,
            signupIp: clientIp,
          },
        });

        // Same Referral row signup() creates — it, not referredById alone,
        // is what commission crediting reads.
        if (referredBy && !isLikelySelfReferral) {
          await tx.referral.create({
            data: { referrerId: referredBy.id, referredId: created.id },
          });
        }

        return created;
      });
    }

    return this.issueSession(user, this.roleOf(user));
  }

  /**
   * Re-issues a fresh token for an already-authenticated session (sliding
   * expiry). Re-derives role and re-checks ban status from the database
   * rather than carrying the old payload forward — otherwise an account
   * removed from ADMIN_EMAILS, or banned after login, keeps its stale
   * privileges for as long as it keeps refreshing before the 7-day expiry.
   */
  async refresh(payload: JwtPayload) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: payload.sub } });
    if (user.isBanned) {
      throw new UnauthorizedException('This account has been suspended');
    }
    return this.issueSession(user, this.roleOf(user));
  }

  /** Bumps tokenVersion so every previously-issued token (this device and any other) stops validating immediately. */
  async logout(userId: string): Promise<{ success: true }> {
    await this.prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
    return { success: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const referredCount = await this.prisma.user.count({ where: { referredById: userId } });
    const earnings = await this.prisma.referral.aggregate({
      where: { referrerId: userId },
      _sum: { totalEarnedCents: true },
    });
    return {
      id: user.id,
      email: user.email,
      avatarUrl: user.avatarUrl,
      fullName: user.fullName,
      backupPhone: user.backupPhone,
      balanceCents: user.balanceCents,
      role: this.roleOf(user),
      rentalLimit: user.rentalLimit,
      referralCode: user.referralCode,
      createdAt: user.createdAt,
      referredCount,
      totalReferralEarningsCents: earnings._sum.totalEarnedCents ?? 0,
      emailVerified: user.emailVerifiedAt !== null,
      twoFactorEnabled: user.twoFactorEnabled,
      transfersEnabled: user.transfersEnabled,
      // The raw key is never persisted (only its hash) or returned again
      // after the one-time regenerate response — this just tells the
      // Profile page whether a key exists at all, for the masked-vs-empty
      // display.
      hasApiKey: user.apiKeyHash !== null,
    };
  }

  /**
   * Full Name / Backup Phone — these used to be local-only form state on
   * the Profile page with no endpoint behind "Save" at all (docs never
   * claimed otherwise; the frontend comment said so directly). Email
   * itself is deliberately not editable here — it's the login identifier,
   * and changing it needs its own verification flow, which doesn't exist.
   */
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName: dto.fullName, backupPhone: dto.backupPhone },
      select: { fullName: true, backupPhone: true },
    });
    return user;
  }

  /**
   * Uploads a new profile photo to Cloudinary and swaps User.avatarUrl to
   * point at it — the old image (if any) is simply orphaned on Cloudinary
   * rather than deleted, same tradeoff most avatar-upload flows make to
   * avoid a delete-then-upload race leaving a user with no photo at all if
   * the upload half fails.
   */
  async updateAvatar(userId: string, file: { buffer: Buffer; mimetype: string; size: number }) {
    const MAX_BYTES = 5 * 1024 * 1024;
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('AVATAR_MUST_BE_AN_IMAGE');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('AVATAR_TOO_LARGE');
    }

    const avatarUrl = await this.cloudinary.uploadImage(file.buffer, 'dicesms/avatars');
    await this.prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
    return { avatarUrl };
  }

  /**
   * Real per-referral breakdown for the Referrals page's history table —
   * each row is one Referral pair this user is the referrer on. "Rentals
   * Done" and "Status" are both derived from the referred account's own
   * real activity (a rental count and emailVerifiedAt), not invented
   * per-row numbers. "Successful" (in the summary) means the referred user
   * has at least one charged rental — an actual paying customer, not just
   * a signup.
   */
  async myReferrals(userId: string, { page = 1, limit = 10, search = '' }: { page?: number; limit?: number; search?: string }) {
    const trimmedSearch = search.trim();
    const where = {
      referrerId: userId,
      ...(trimmedSearch ? { referred: { email: { contains: trimmedSearch, mode: 'insensitive' as const } } } : {}),
    };

    const [rows, total, successfulReferrals] = await Promise.all([
      this.prisma.referral.findMany({
        where,
        include: {
          referred: {
            select: {
              email: true,
              emailVerifiedAt: true,
              _count: { select: { rentals: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.referral.count({ where }),
      this.prisma.referral.count({
        where: { referrerId: userId, referred: { rentals: { some: { status: { in: ['RECEIVED', 'FINISHED'] } } } } },
      }),
    ]);

    const items = rows.map((r) => ({
      email: r.referred.email,
      joinedAt: r.createdAt,
      rentalsDone: r.referred._count.rentals,
      status: r.referred.emailVerifiedAt !== null ? ('verified' as const) : ('active' as const),
      commissionEarnedCents: r.totalEarnedCents,
    }));

    return {
      items,
      total,
      page,
      limit,
      pageCount: Math.max(1, Math.ceil(total / limit)),
      successfulReferrals,
    };
  }

  /** Returns the new key exactly once — only its hash is ever persisted. */
  async regenerateApiKey(userId: string): Promise<{ apiKey: string }> {
    const apiKey = `odosms_${randomBytes(24).toString('hex')}`;
    await this.prisma.user.update({
      where: { id: userId },
      data: { apiKeyHash: hashApiKey(apiKey) },
    });
    return { apiKey };
  }

  async findByApiKey(rawKey: string) {
    return this.prisma.user.findUnique({ where: { apiKeyHash: hashApiKey(rawKey) } });
  }

  /**
   * Self-service opt-in for peer-to-peer wallet transfers — defaults to
   * false (WalletService.transfer's TRANSFERS_DISABLED guard), and until
   * now nothing anywhere ever set it true, so the Transfer tab was
   * unreachable for every real user (docs/11-maintenance/known-limitations.md).
   */
  async setTransfersEnabled(userId: string, enabled: boolean): Promise<{ transfersEnabled: boolean }> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { transfersEnabled: enabled },
      select: { transfersEnabled: true },
    });
    return user;
  }

  /**
   * Always resolves the same way whether or not the email has an account —
   * a differing response would let an attacker enumerate registered emails.
   * Only sends a real email (and only creates a token) when the account
   * exists.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const message = 'If an account with that email exists, a reset link has been sent.';
    if (!user) return { message };

    const rawToken = randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashApiKey(rawToken),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    });

    const siteUrl = process.env.CORS_ORIGIN ?? 'http://localhost:3001';
    const resetLink = `${siteUrl}/reset-password?token=${rawToken}`;
    // Caught rather than left to propagate: an unguarded throw here would
    // 500 this request for a real, registered email while every unknown
    // email above still gets a clean 200 with the same generic message —
    // that difference is itself an email-enumeration side channel (and
    // during any real SMTP outage, every genuine reset attempt would fail
    // loudly while every guess against a nonexistent account wouldn't).
    // The token is already created either way; only the notification
    // failed, so the response stays identical regardless.
    try {
      await this.mail.sendMail(
        user.email,
        'Reset your DiceSMS password',
        `Click the link below to set a new password. This link expires in 1 hour and can only be used once.\n\n${resetLink}\n\nIf you didn't request this, you can safely ignore this email.`,
      );
    } catch (err) {
      this.logger.warn(`Failed to send password-reset email to ${user.email}: ${err}`);
    }

    return { message };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = hashApiKey(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('This reset link is invalid or has expired');
    }

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } }, // resetting the password also invalidates any existing sessions
      }),
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);

    return { message: 'Password updated — you can now log in with your new password.' };
  }

  /**
   * Best-effort, called from signup and from resendVerificationEmail below
   * (which is the rate-limited, authenticated entry point — see its
   * @Throttle in auth.controller.ts).
   */
  private async sendVerificationEmail(userId: string, email: string): Promise<void> {
    const rawToken = randomBytes(32).toString('hex');
    // Two ways into the same token row: the link carries the long random
    // token, the code is for typing in by hand. Verifying either one marks
    // the row used, so the other stops working at the same moment.
    const rawCode = generateVerificationCode();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashApiKey(rawToken),
        codeHash: hashApiKey(rawCode),
        expiresAt: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS),
      },
    });

    const siteUrl = (process.env.CORS_ORIGIN ?? 'http://localhost:3001').split(',')[0].trim();
    const verifyLink = `${siteUrl}/verify-email?token=${rawToken}`;
    await this.mail.sendMail(
      email,
      'Verify your DiceSMS email address',
      `Welcome to DiceSMS. Verify your email address to finish setting up your account.\n\n` +
        `Your verification code is: ${rawCode}\n\n` +
        `Enter it on the verification page, or click this link instead:\n\n${verifyLink}\n\n` +
        `Either one works — whichever is easier. Both expire in 24 hours.`,
    );
  }

  /**
   * Verifies by the 6-digit code from the same email as the link. Requires a
   * session (the caller is the account being verified — they were signed in
   * at signup), which is what makes looking the code up by user rather than
   * globally possible: six digits is far too small a space to accept as a
   * standalone lookup key.
   */
  async verifyEmailByCode(userId: string, code: string): Promise<{ message: string }> {
    const record = await this.prisma.emailVerificationToken.findFirst({
      where: {
        userId,
        codeHash: hashApiKey(code.trim()),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw new UnauthorizedException('That code is incorrect or has expired');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Email verified.' };
  }

  /**
   * Self-service resend for a signed-in user whose original verification
   * email was lost or expired — the profile page's "Unverified" badge had
   * no way to trigger this before. Unlike forgotPassword there's no
   * email-enumeration concern (the caller is already authenticated as this
   * exact account), so this can just throw on the "nothing to do" case
   * instead of always returning the same generic message.
   */
  async resendVerificationEmail(userId: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.emailVerifiedAt) {
      throw new BadRequestException('This email is already verified.');
    }
    await this.sendVerificationEmail(user.id, user.email);
    return { message: 'Verification email sent.' };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ message: string }> {
    const tokenHash = hashApiKey(dto.token);
    const record = await this.prisma.emailVerificationToken.findUnique({ where: { tokenHash } });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('This verification link is invalid or has expired');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
      this.prisma.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);

    return { message: 'Email verified.' };
  }

  /** Generates (but does not yet enable) a TOTP secret for this account. */
  async setupTwoFactor(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const secret = totp.generateSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorSecret: secret } });
    const otpauthUrl = totp.generateURI({ issuer: 'DiceSMS', label: user.email, secret });
    return { secret, otpauthUrl };
  }

  /**
   * Confirms the authenticator app is actually working before turning 2FA
   * on. Also bumps tokenVersion — same pattern as resetPassword/
   * deleteAccount below — and re-issues a fresh session for the tab that
   * just did this, so turning 2FA on doesn't also silently log this device
   * out. Without the bump, any *other* still-valid session (a second
   * device, or simply an old cookie nobody logged out of) would go on
   * skipping the 2FA prompt forever: login() only ever checks
   * twoFactorEnabled while actually issuing a new token, not against
   * tokens that already exist.
   */
  async enableTwoFactor(userId: string, dto: EnableTwoFactorDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.twoFactorSecret) {
      throw new UnauthorizedException('Call /auth/2fa/setup first');
    }
    const result = await totp.verify({
      secret: user.twoFactorSecret,
      token: dto.code,
      epochTolerance: TOTP_EPOCH_TOLERANCE_S,
    });
    if (!result.valid) {
      throw new UnauthorizedException('Invalid two-factor code');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true, tokenVersion: { increment: 1 } },
    });
    return { enabled: true as const, ...this.issueSession(updated, this.roleOf(updated)) };
  }

  /** Same session-invalidation reasoning as enableTwoFactor above, in reverse. */
  async disableTwoFactor(userId: string, dto: DisableTwoFactorDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Incorrect password');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false, twoFactorSecret: null, tokenVersion: { increment: 1 } },
    });
    return { enabled: false as const, ...this.issueSession(updated, this.roleOf(updated)) };
  }

  /**
   * Soft delete — financial history (rentals/transactions) must survive for
   * audit purposes, so this never removes the User row. It reuses the
   * existing isBanned login gate (so a "deleted" account simply can't log
   * back in) and bumps tokenVersion to kill the current session too.
   *
   * email is deliberately rewritten (not left as-is) — email has a DB-level
   * @unique constraint, and signup()/loginWithGoogle() both look a new
   * account up by exact email match. Leaving the original email on this row
   * forever meant that email could never be used to sign up again, even
   * though the deleted account can never log back in either way — an
   * unintended side effect of "never hard-delete", not a deliberate policy.
   * The tombstoned value still contains the original email as a substring
   * (deleted_<userId>_<email>) so it stays admin-search-findable and
   * human-recognizable in the audit trail — only the exact-match lookups
   * that gate signup/login stop matching it.
   */
  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<{ success: true }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Incorrect password');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        isBanned: true,
        tokenVersion: { increment: 1 },
        email: `deleted_${userId}_${user.email}`,
      },
    });
    return { success: true };
  }

  /**
   * `User.role` (DB) is the day-to-day way admins are managed, via
   * /admin/settings — see admin-settings.service.ts. ADMIN_EMAILS stays as a
   * permanent break-glass fallback on top of it (OR'd in below): a bad DB
   * state or an accidentally-revoked account can never fully lock out
   * whoever controls the deployment's env vars. Staff has no such
   * fallback — it's a lower-privilege, DB-only role.
   */
  private roleOf(user: { email: string; role: UserRole }): UserRole {
    if (user.role === 'admin') return 'admin';
    if (user.role === 'staff') return 'staff';
    const adminEmails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    return adminEmails.includes(user.email.toLowerCase()) ? 'admin' : 'user';
  }

  private issueSession(
    user: { id: string; email: string; tokenVersion: number; emailVerifiedAt: Date | null },
    role: UserRole,
  ) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role,
      tokenVersion: user.tokenVersion,
      emailVerified: user.emailVerifiedAt !== null,
    };
    const accessToken = this.jwt.sign(payload);
    return { accessToken, user: { id: user.id, email: user.email, role } };
  }
}
