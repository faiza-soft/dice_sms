import { Module } from '@nestjs/common';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';
import { ProviderRouterService } from './provider-router.service';

@Module({
  providers: [MockProviderAdapter, SmsManAdapter, ProviderRouterService],
  exports: [ProviderRouterService],
})
export class ProviderModule {}
