import { Module } from '@nestjs/common';
import { AdminAuditModule } from './admin-audit.module';
import { AdminBillingModule } from './admin-billing.module';
import { AdminCmsModule } from './admin-cms.module';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminProvidersModule } from './admin-providers.module';
import { AdminUsersModule } from './admin-users.module';

/**
 * Composes the admin surface's five feature modules (docs/CODE_REVIEW.md
 * A-4) — was previously one flat module importing 28 providers directly.
 * AdminOverviewController/Service stay declared here rather than in a
 * dedicated module of their own: a single controller/service pair with no
 * dependencies beyond the always-available PrismaService isn't worth a
 * fifth wrapper module.
 */
@Module({
  imports: [
    AdminAuditModule,
    AdminCmsModule,
    AdminUsersModule,
    AdminProvidersModule,
    AdminBillingModule,
  ],
  controllers: [AdminOverviewController],
  providers: [AdminOverviewService],
})
export class AdminModule {}
