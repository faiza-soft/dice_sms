import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { DisableTwoFactorDto } from './dto/disable-two-factor.dto';
import { EnableTwoFactorDto } from './dto/enable-two-factor.dto';
import { generateVerificationCode, issueSession, roleOf } from './auth.helpers';
import { hashApiKey } from './auth.helpers';
import * as argon2 from 'argon2';

// Short-lived by design — a 2FA code is meant to be used within the same
// browser session that requested it, not saved for later like the
// 24-hour email-verification link/code.
const TWO_FACTOR_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// Bounds brute force per issued code — the controller's @Throttle is
// per-IP, which a distributed attacker (spreading guesses across many
// source IPs) can stay under while still covering a meaningful fraction of
// the 6-digit space within the 10-minute TTL. This is independent of that:
// once a code hits this many wrong guesses, consumeTwoFactorCode() excludes
// it from matching entirely, forcing a resend for a fresh code/counter.
const MAX_TWO_FACTOR_ATTEMPTS = 5;

@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  /**
   * Short-lived, single-purpose token: identifies "this exact account just
   * proved its password" without being a usable session — JwtStrategy would
   * reject it anyway (no role/tokenVersion claims to match), but
   * verifyTwoFactorLogin also checks `purpose` explicitly rather than
   * relying on that as the only guard. Same lifetime as the emailed code
   * itself (TWO_FACTOR_CODE_TTL_MS) — a shorter one would make an
   * otherwise-still-valid code unverifiable once this expired first.
   *
   * Public — SessionService.login() calls this directly when a password
   * check passes on a 2FA-enabled account.
   */
  issuePendingTwoFactorToken(userId: string): string {
    return this.jwt.sign(
      { sub: userId, purpose: 'pending-2fa' },
      { expiresIn: Math.floor(TWO_FACTOR_CODE_TTL_MS / 1000) },
    );
  }

  /**
   * Generates, stores (hashed), and emails a 6-digit code — shared by
   * login()'s per-attempt challenge and requestEnableTwoFactorCode's
   * confirm-before-enabling step, so the two can't drift.
   *
   * Public — SessionService.login() calls this directly.
   */
  async issueAndSendTwoFactorCode(
    userId: string,
    email: string,
  ): Promise<void> {
    const rawCode = generateVerificationCode();
    await this.prisma.twoFactorCode.create({
      data: {
        userId,
        codeHash: hashApiKey(rawCode),
        expiresAt: new Date(Date.now() + TWO_FACTOR_CODE_TTL_MS),
      },
    });
    await this.mail.sendMail(
      email,
      'Your DiceSMS verification code',
      `Your two-factor verification code is: ${rawCode}\n\nThis code expires in 10 minutes. If you didn't request this, you can safely ignore this email.`,
    );
  }

  /**
   * Matches a code against the most recent unused, unexpired
   * TwoFactorCode row for this user, and marks it used if it matches.
   * Shared by verifyTwoFactorLogin and enableTwoFactor.
   */
  private async consumeTwoFactorCode(
    userId: string,
    code: string,
  ): Promise<boolean> {
    // Looked up by user + recency first, *then* compared — not filtered by
    // codeHash in the query itself. That's what makes only the latest code
    // count: a resend (or a second login attempt) issues a new row without
    // touching the old one, so if the match were "any unused, unexpired row
    // with this hash" a stale code would keep working right up until its
    // own 10-minute expiry, even after a newer one superseded it.
    const record = await this.prisma.twoFactorCode.findFirst({
      where: {
        userId,
        usedAt: null,
        expiresAt: { gt: new Date() },
        failedAttempts: { lt: MAX_TWO_FACTOR_ATTEMPTS },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) return false;
    // Constant-time, matching this codebase's own convention for comparing
    // any other secret-derived value (auth.controller.ts's proxy-secret
    // check, merchant-gateway.gateway.ts's webhook signature) — both sides
    // are SHA-256 digests rather than the raw 6-digit code, so a timing
    // side-channel here wouldn't meaningfully leak the code itself, but a
    // plain !== still broke that convention for no reason.
    const expected = Buffer.from(record.codeHash);
    const actual = Buffer.from(hashApiKey(code.trim()));
    const matches =
      expected.length === actual.length && timingSafeEqual(expected, actual);
    if (!matches) {
      // Count this guess against the code even though it was wrong —
      // bounds brute force to MAX_TWO_FACTOR_ATTEMPTS guesses per issued
      // code. Fire-and-forget-shaped but awaited: no claim/race concern
      // here since losing a concurrent increment just under-counts by one,
      // which only makes the bound slightly more permissive, never less.
      await this.prisma.twoFactorCode.updateMany({
        where: { id: record.id, usedAt: null },
        data: { failedAttempts: { increment: 1 } },
      });
      return false;
    }
    // Conditional on the WHERE clause, not a separate read-then-write — the
    // find above and this update aren't atomic together, so two concurrent
    // verify attempts with the same valid code could otherwise both pass
    // the check above before either update ran. Only the caller that
    // actually wins the claim gets `true` back.
    const claimed = await this.prisma.twoFactorCode.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return claimed.count === 1;
  }

  /**
   * Shared by verifyTwoFactorLogin and resendTwoFactorLoginCode: decodes and
   * validates a pendingToken, then loads and re-checks the account it names
   * (ban status, still has 2FA on) — both need this exact sequence, so it
   * lives in one place rather than two copies that could drift.
   */
  private async resolvePendingTwoFactorUser(
    pendingToken: string,
  ): Promise<User> {
    let payload: { sub: string; purpose: string };
    try {
      payload = await this.jwt.verifyAsync(pendingToken);
    } catch {
      throw new UnauthorizedException(
        'This verification session has expired — please log in again',
      );
    }
    if (payload.purpose !== 'pending-2fa') {
      throw new UnauthorizedException(
        'This verification session has expired — please log in again',
      );
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: payload.sub },
    });
    if (user.isBanned) {
      throw new UnauthorizedException('This account has been suspended');
    }
    if (!user.twoFactorEnabled) {
      throw new UnauthorizedException(
        'Two-factor authentication is not enabled on this account',
      );
    }
    return user;
  }

  /**
   * Resends the login code without asking for the password again — the
   * still-valid pendingToken from the original login attempt is proof
   * enough that this device already passed that step once.
   */
  async resendTwoFactorLoginCode(
    pendingToken: string,
  ): Promise<{ message: string }> {
    const user = await this.resolvePendingTwoFactorUser(pendingToken);
    await this.issueAndSendTwoFactorCode(user.id, user.email);
    return { message: 'Verification code sent.' };
  }

  /**
   * Step two of the web frontend's /login → /login/verify flow. Takes the
   * pendingToken from step one instead of the password again — by the time
   * someone reaches this page they've already proven the password once.
   */
  async verifyTwoFactorLogin(pendingToken: string, code: string) {
    const user = await this.resolvePendingTwoFactorUser(pendingToken);
    const valid = await this.consumeTwoFactorCode(user.id, code);
    if (!valid) {
      throw new UnauthorizedException('That code is incorrect or has expired');
    }

    return issueSession(this.jwt, user, roleOf(user));
  }

  /**
   * Sends the confirmation code that has to be entered to actually turn 2FA
   * on — proves the account's own inbox is reachable before enabling
   * something that will gate every future login through it.
   */
  async requestEnableTwoFactorCode(
    userId: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.twoFactorEnabled) {
      throw new UnauthorizedException(
        'Two-factor authentication is already enabled.',
      );
    }
    await this.issueAndSendTwoFactorCode(user.id, user.email);
    return { message: 'Verification code sent.' };
  }

  /**
   * Confirms the emailed code before turning 2FA on. Also bumps
   * tokenVersion — same pattern as resetPassword/deleteAccount — and
   * re-issues a fresh session for the tab that just did this, so turning
   * 2FA on doesn't also silently log this device out. Without the bump,
   * any *other* still-valid session (a second device, or simply an old
   * cookie nobody logged out of) would go on skipping the 2FA challenge
   * forever: login() only ever checks twoFactorEnabled while actually
   * issuing a new token, not against tokens that already exist.
   */
  async enableTwoFactor(userId: string, dto: EnableTwoFactorDto) {
    const valid = await this.consumeTwoFactorCode(userId, dto.code);
    if (!valid) {
      throw new UnauthorizedException('That code is incorrect or has expired');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true, tokenVersion: { increment: 1 } },
    });
    return {
      enabled: true as const,
      ...issueSession(this.jwt, updated, roleOf(updated)),
    };
  }

  /** Same session-invalidation reasoning as enableTwoFactor, in reverse. */
  async disableTwoFactor(userId: string, dto: DisableTwoFactorDto) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Incorrect password');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false, tokenVersion: { increment: 1 } },
    });
    return {
      enabled: false as const,
      ...issueSession(this.jwt, updated, roleOf(updated)),
    };
  }
}
