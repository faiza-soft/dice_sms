import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { WalletModule } from '../wallet/wallet.module';
import { AdminAuditModule } from './admin-audit.module';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { AdminManualDepositsController } from './admin-manual-deposits.controller';
import { AdminManualDepositsService } from './admin-manual-deposits.service';
import { AdminPaymentGatewaysController } from './admin-payment-gateways.controller';
import { AdminPaymentGatewaysService } from './admin-payment-gateways.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminReferralsController } from './admin-referrals.controller';
import { AdminReferralsService } from './admin-referrals.service';
import { FraudDetectionCron } from './fraud-detection.cron';

/** Money movement and its risk surface: payments/refunds, referral payouts, fraud flags, manual deposit review (docs/CODE_REVIEW.md A-4). */
@Module({
  imports: [AdminAuditModule, UploadsModule, WalletModule],
  controllers: [
    AdminPaymentsController,
    AdminReferralsController,
    AdminFraudController,
    AdminManualDepositsController,
    AdminPaymentGatewaysController,
  ],
  providers: [
    AdminPaymentsService,
    AdminReferralsService,
    AdminFraudService,
    FraudDetectionCron,
    AdminManualDepositsService,
    AdminPaymentGatewaysService,
  ],
})
export class AdminBillingModule {}
