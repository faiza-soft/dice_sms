import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import type { JwtPayload } from '../jwt-payload';
import { resolveJwtSecret } from '../jwt-secret';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(config),
    });
  }

  /**
   * A cryptographically valid, unexpired token isn't sufficient on its own —
   * it also has to match the account's *current* tokenVersion (bumped by
   * logout/password-reset/account-deletion, see session.service.ts and
   * password-reset.service.ts) and the
   * account has to still be in good standing right now, not just at the
   * moment the token was issued. This is what makes logout/ban actually
   * revoke access instead of just clearing a cookie — every guarded request
   * pays one extra indexed lookup by primary key for it.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { tokenVersion: true, isBanned: true, deletedAt: true },
    });

    if (
      !user ||
      user.isBanned ||
      user.deletedAt ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    // Whatever is returned here becomes `request.user` in guarded routes.
    return payload;
  }
}
