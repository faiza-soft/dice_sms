import { Module } from '@nestjs/common';
import { AdminAuditModule } from './admin-audit.module';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminReferralsController } from './admin-referrals.controller';
import { AdminReferralsService } from './admin-referrals.service';
import { FraudDetectionCron } from './fraud-detection.cron';

/** Money movement and its risk surface: payments/refunds, referral payouts, fraud flags (docs/CODE_REVIEW.md A-4). */
@Module({
  imports: [AdminAuditModule],
  controllers: [
    AdminPaymentsController,
    AdminReferralsController,
    AdminFraudController,
  ],
  providers: [
    AdminPaymentsService,
    AdminReferralsService,
    AdminFraudService,
    FraudDetectionCron,
  ],
})
export class AdminBillingModule {}
