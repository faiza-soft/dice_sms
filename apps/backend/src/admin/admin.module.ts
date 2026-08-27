import { Module } from '@nestjs/common';
import { AdminAuditService } from './admin-audit.service';
import { AdminCmsController } from './admin-cms.controller';
import { AdminCmsService } from './admin-cms.service';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';
import { AdminServicesController } from './admin-services.controller';
import { AdminServicesService } from './admin-services.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

@Module({
  controllers: [
    AdminOverviewController,
    AdminServicesController,
    AdminUsersController,
    AdminProvidersController,
    AdminPaymentsController,
    AdminCmsController,
    AdminSettingsController,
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
  ],
})
export class AdminModule {}
