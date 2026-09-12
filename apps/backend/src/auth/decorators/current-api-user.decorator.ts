import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { User } from '@prisma/client';

/** Companion to ApiKeyGuard — reads the user it already loaded onto the request. */
export const CurrentApiUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User => {
    const request = ctx.switchToHttp().getRequest<{ odoUser: User }>();
    return request.odoUser;
  },
);
