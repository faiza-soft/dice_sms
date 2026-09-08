import { Module } from '@nestjs/common';
import { ProviderModule } from '../provider/provider.module';
import { AdminAuditLogController } from './admin-audit-log.controller';
import { AdminAuditService } from './admin-audit.service';
import { AdminBlogController } from './admin-blog.controller';
import { AdminBlogService } from './admin-blog.service';
import { AdminCmsController } from './admin-cms.controller';
import { AdminCmsService } from './admin-cms.service';
import { AdminFaqController } from './admin-faq.controller';
import { AdminFaqService } from './admin-faq.service';
import { AdminFeaturesController } from './admin-features.controller';
import { AdminFeaturesService } from './admin-features.service';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { FraudDetectionCron } from './fraud-detection.cron';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminPagesController } from './admin-pages.controller';
import { AdminPagesService } from './admin-pages.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';
import { AdminReferralsController } from './admin-referrals.controller';
import { AdminReferralsService } from './admin-referrals.service';
import { AdminServicesController } from './admin-services.controller';
import { AdminServicesService } from './admin-services.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminSuggestionsController } from './admin-suggestions.controller';
import { AdminSuggestionsService } from './admin-suggestions.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [ProviderModule],
  controllers: [
    AdminOverviewController,
    AdminServicesController,
    AdminUsersController,
    AdminProvidersController,
    AdminPaymentsController,
    AdminCmsController,
    AdminSettingsController,
    AdminFaqController,
    AdminFeaturesController,
    AdminPagesController,
    AdminBlogController,
    AdminReferralsController,
    AdminAuditLogController,
    AdminSuggestionsController,
    AdminFraudController,
  ],
  providers: [
    AdminAuditService,
    AdminOverviewService,
    AdminServicesService,
    AdminUsersService,
    AdminProvidersService,
    AdminPaymentsService,
    AdminCmsService,
    AdminSettingsService,
    AdminFaqService,
    AdminFeaturesService,
    AdminPagesService,
    AdminBlogService,
    AdminReferralsService,
    AdminSuggestionsService,
    AdminFraudService,
    FraudDetectionCron,
  ],
})
export class AdminModule {}
