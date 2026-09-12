import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles.decorator';

/** Shorthand for every /admin/* endpoint: valid session + role === 'admin'. */
export function AdminOnly() {
  return applyDecorators(
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles('admin'),
    ApiBearerAuth(),
  );
}

/**
 * For read-only admin endpoints staff is also allowed to call — see
 * Role.staff in schema.prisma. Never use this on a mutating endpoint.
 */
export function StaffOrAdmin() {
  return applyDecorators(
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles('staff', 'admin'),
    ApiBearerAuth(),
  );
}
