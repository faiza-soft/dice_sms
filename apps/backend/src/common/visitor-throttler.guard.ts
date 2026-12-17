import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { trustedClientIp } from '../auth/internal-proxy-secret';
import type { JwtPayload } from '../auth/jwt-payload';
import { resolveJwtSecret } from '../auth/jwt-secret';

/**
 * Rate-limits each visitor separately. Nearly every request arrives through
 * the Next.js server, so the stock guard's req.ip is that one server's
 * address: all customers shared a single bucket, e.g. 10 logins a minute for
 * the whole site.
 *
 * Counted per account when signed in, otherwise per visitor IP. Both are
 * only believed with proof (a valid token signature, the proxy's secret) —
 * a caller inventing them would otherwise get a fresh allowance each time.
 */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService) private readonly config!: ConfigService;
  private readonly jwt = new JwtService();

  protected getTracker(req: Request): Promise<string> {
    // Login, signup, password reset and 2FA stay per-IP even with a token
    // attached: their limits stop guessing, and an attacker could otherwise
    // multiply them by signing up several accounts.
    const guessable = req.method === 'POST' && req.path.startsWith('/auth/');
    const userId = guessable ? undefined : this.userId(req);
    if (userId) return Promise.resolve(`user:${userId}`);

    const ip = trustedClientIp(
      this.config,
      req.get('x-client-ip'),
      req.get('x-internal-proxy-secret'),
    );
    return Promise.resolve(ip ?? req.ip ?? 'unknown');
  }

  /** Signature and expiry only — revocation is JwtStrategy's job and needs a DB read this must not add to every request. */
  private userId(req: Request): string | undefined {
    const token = /^Bearer (.+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) return undefined;
    try {
      return this.jwt.verify<JwtPayload>(token, {
        secret: resolveJwtSecret(this.config),
      }).sub;
    } catch {
      return undefined;
    }
  }
}
