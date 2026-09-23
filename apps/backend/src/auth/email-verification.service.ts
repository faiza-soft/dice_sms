import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { generateVerificationCode, hashApiKey } from './auth.helpers';

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /**
   * Best-effort, called from SessionService.signup() and from
   * resendVerificationEmail below (which is the rate-limited, authenticated
   * entry point — see its @Throttle in auth.controller.ts).
   *
   * Public — SessionService.signup() calls this directly.
   */
  async sendVerificationEmail(userId: string, email: string): Promise<void> {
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

    const siteUrl = (process.env.CORS_ORIGIN ?? 'http://localhost:3001')
      .split(',')[0]
      .trim();
    const verifyLink = `${siteUrl}/verify-email?token=${rawToken}`;

    await this.mail.sendMail(
      email,
      'Verify your DiceSMS email',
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
  async verifyEmailByCode(
    userId: string,
    code: string,
  ): Promise<{ message: string }> {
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

    await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not a separate read-then-write —
      // the find above and this update aren't atomic together, so two
      // concurrent requests with the same still-valid code could otherwise
      // both pass the check above before either update committed. Same
      // idiom as password-reset.service.ts's resetPassword() and
      // two-factor.service.ts's consumeTwoFactorCode() (ADR-007).
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new UnauthorizedException(
          'That code is incorrect or has expired',
        );
      }
      await tx.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date() },
      });
    });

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
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException(
        'This verification link is invalid or has expired',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Same claim idiom as verifyEmailByCode() above (ADR-007) — two
      // concurrent requests with the same still-valid link (an old
      // bookmark clicked twice in different tabs, say) could otherwise
      // both pass the check above before either update committed.
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new UnauthorizedException(
          'This verification link is invalid or has expired',
        );
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });

    return { message: 'Email verified.' };
  }
}
