import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import type { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailVerificationService } from './email-verification.service';
import { TwoFactorService } from './two-factor.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import type { JwtPayload } from './jwt-payload';
import { generateReferralCode, issueSession, roleOf } from './auth.helpers';

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  // Verifies the ID token's signature/audience against Google's own keys —
  // undefined GOOGLE_CLIENT_ID is fine here, loginWithGoogle() checks for
  // that itself before ever calling verifyIdToken.
  private readonly googleClient = new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly twoFactor: TwoFactorService,
    private readonly emailVerification: EmailVerificationService,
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
    code: string | undefined,
    clientIp: string | undefined,
  ): Promise<{ referredBy: User | null; isLikelySelfReferral: boolean }> {
    if (!code) return { referredBy: null, isLikelySelfReferral: false };

    const referredBy = await this.prisma.user.findUnique({
      where: { referralCode: code.trim().toUpperCase() },
    });
    if (!referredBy || referredBy.deletedAt || referredBy.isBanned) {
      return { referredBy: null, isLikelySelfReferral: false };
    }

    const isLikelySelfReferral =
      !!clientIp && !!referredBy.signupIp && clientIp === referredBy.signupIp;
    if (isLikelySelfReferral) {
      this.logger.warn(
        `Referral code ${code} matched referrer ${referredBy?.id}'s own signup IP — skipping Referral creation (likely self-referral)`,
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
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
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
    this.emailVerification
      .sendVerificationEmail(user.id, user.email)
      .catch((err) => {
        this.logger.warn(
          `Failed to send verification email to ${user.email}: ${err}`,
        );
      });

    return issueSession(this.jwt, user, roleOf(user));
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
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
      // Email-delivered, so unlike the authenticator-app scheme this
      // replaced there's no code sitting ready on the user's device — it
      // has to be sent right now, every attempt, before the web frontend's
      // /login/verify page can ask for it. The pendingToken carries proof
      // that the password step already passed, so that page never needs
      // the password again.
      await this.twoFactor.issueAndSendTwoFactorCode(user.id, user.email);
      throw new UnauthorizedException({
        message: 'TWO_FACTOR_REQUIRED',
        pendingToken: this.twoFactor.issuePendingTwoFactorToken(user.id),
      });
    }

    return issueSession(this.jwt, user, roleOf(user));
  }

  /**
   * Verifies a Google Identity Services ID token server-side and either logs
   * in the matching account or creates one — Google has already confirmed
   * the email, so there's no separate verification step. An account created
   * this way gets a random, never-shared password hash (the column is
   * required) so it can only ever be signed into via Google.
   *
   * A referral code only ever applies on the create branch — signing an
   * already-established account to a referrer.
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
      throw new UnauthorizedException(
        'This Google account has no verified email',
      );
    }

    let user = await this.prisma.user.findUnique({
      where: { email: payload.email },
    });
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
            email: payload.email!,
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

    return issueSession(this.jwt, user, roleOf(user));
  }

  /**
   * Re-issues a fresh token for an already-authenticated session (sliding
   * expiry). Re-derives role and re-checks ban status from the database
   * rather than carrying the old payload forward — otherwise an account
   * removed from ADMIN_EMAILS, or banned after login, keeps its stale
   * privileges for as long as it keeps refreshing before the 7-day expiry.
   */
  async refresh(payload: JwtPayload) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: payload.sub },
    });
    if (user.isBanned) {
      throw new UnauthorizedException('This account has been suspended');
    }
    return issueSession(this.jwt, user, roleOf(user));
  }

  /** Bumps tokenVersion so every previously-issued token (this device and any other) stops validating immediately. */
  async logout(userId: string): Promise<{ success: true }> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
    return { success: true };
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
  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
  ): Promise<{ success: true }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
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
   * Self-service, from the account settings page — distinct from
   * forgotPassword/resetPassword's token-based flow (that one's for a
   * locked-out user with no session at all; this one's for someone who's
   * already logged in and just wants to change it).
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const currentValid = await argon2.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!currentValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await argon2.hash(dto.newPassword);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, tokenVersion: { increment: 1 } }, // same "changing the password invalidates other sessions" policy as resetPassword
    });
    // Re-issue a fresh token bound to the new tokenVersion — otherwise the
    // caller's own just-used token is immediately stale and they're logged
    // out by the very request that changed their password.
    return issueSession(this.jwt, updated, roleOf(updated));
  }
}
