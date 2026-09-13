import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { hashApiKey } from './auth.helpers';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /**
   * Always resolves the same way whether or not the email has an account —
   * a differing response would let an attacker enumerate registered emails.
   * Only sends a real email (and only creates a token) when the account
   * exists.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    const message =
      'If an account with that email exists, a reset link has been sent.';
    if (!user) return { message };

    const rawToken = randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashApiKey(rawToken),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    });

    const siteUrl = (process.env.CORS_ORIGIN ?? 'http://localhost:3001')
      .split(',')[0]
      .trim();
    const resetLink = `${siteUrl}/reset-password?token=${rawToken}`;

    // Deliberately not awaited-into-failure — a real email send failure
    // shouldn't change the response the caller sees (see the comment above)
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
      this.logger.warn(
        `Failed to send password-reset email to ${user.email}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return { message };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = hashApiKey(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException(
        'This reset link is invalid or has expired',
      );
    }

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not the separate read-then-write
      // above — usedAt was only checked outside this transaction, so two
      // concurrent resetPassword calls with the same token (each with
      // their own newPassword) could otherwise both pass that check before
      // either transaction committed. Claiming usedAt here first closes
      // that race the same way wallet.service.ts's transfer/deposit-credit
      // guards already do for balance changes.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new UnauthorizedException(
          'This reset link is invalid or has expired',
        );
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } }, // resetting the password also invalidates any existing sessions
      });
    });

    return {
      message: 'Password updated — you can now log in with your new password.',
    };
  }
}
