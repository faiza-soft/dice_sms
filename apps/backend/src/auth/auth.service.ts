import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';

export function hashApiKey(rawKey: string): string {
  // API keys are high-entropy random tokens, not user-chosen passwords, so a
  // fast deterministic hash (for an O(1) unique-index lookup by hash) is the
  // right tool here — argon2 is for passwords, not for this.
  return createHash('sha256').update(rawKey).digest('hex');
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: 'user' | 'admin';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async signup(dto: SignupDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const referredBy = dto.referralCode
      ? await this.prisma.user.findUnique({ where: { referralCode: dto.referralCode } })
      : null;

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        referredById: referredBy?.id,
      },
    });

    return this.issueSession(user.id, user.email, this.roleOf(user));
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

    return this.issueSession(user.id, user.email, this.roleOf(user));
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
    return this.issueSession(user.id, user.email, this.roleOf(user));
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const referredCount = await this.prisma.user.count({ where: { referredById: userId } });
    return {
      id: user.id,
      email: user.email,
      balanceCents: user.balanceCents,
      role: this.roleOf(user),
      rentalLimit: user.rentalLimit,
      referralCode: user.referralCode,
      createdAt: user.createdAt,
      referredCount,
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
   * `User.role` (DB) is the day-to-day way admins are managed, via
   * /admin/settings — see admin-settings.service.ts. ADMIN_EMAILS stays as a
   * permanent break-glass fallback on top of it (OR'd in below): a bad DB
   * state or an accidentally-revoked account can never fully lock out
   * whoever controls the deployment's env vars.
   */
  private roleOf(user: { email: string; role: 'user' | 'admin' }): 'user' | 'admin' {
    if (user.role === 'admin') return 'admin';
    const adminEmails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    return adminEmails.includes(user.email.toLowerCase()) ? 'admin' : 'user';
  }

  private issueSession(sub: string, email: string, role: 'user' | 'admin') {
    const payload: JwtPayload = { sub, email, role };
    const accessToken = this.jwt.sign(payload);
    return { accessToken, user: { id: sub, email, role } };
  }
}
