import { Module } from '@nestjs/common';
import { ProviderModule } from '../provider/provider.module';
import { AdminAuditModule } from './admin-audit.module';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';
import { AdminServicesController } from './admin-services.controller';
import { AdminServicesService } from './admin-services.service';
import { ServicePricingService } from './service-pricing.service';
import { ProviderCostSyncService } from './provider-cost-sync.service';
import { ProviderBalanceMonitorService } from './provider-balance-monitor.service';

/**
 * Wholesale provider accounts and the retail service/pricing catalog
 * (docs/CODE_REVIEW.md A-4) — kept in one module rather than split further:
 * AdminProvidersService directly injects AdminServicesService (a service
 * edit re-derives from the same provider mapping), so splitting them would
 * only add a cross-module import for two already tightly-coupled classes.
 */
@Module({
  imports: [AdminAuditModule, ProviderModule],
  controllers: [AdminProvidersController, AdminServicesController],
  providers: [
    AdminProvidersService,
    AdminServicesService,
    ServicePricingService,
    ProviderCostSyncService,
    ProviderBalanceMonitorService,
  ],
})
export class AdminProvidersModule {}
