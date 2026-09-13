import { Module } from '@nestjs/common';
import { AdminAuditModule } from './admin-audit.module';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

/** User accounts: search, ban, balance adjustment (docs/CODE_REVIEW.md A-4). */
@Module({
  imports: [AdminAuditModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminUsersModule {}
