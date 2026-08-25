import { Module } from '@nestjs/common';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';
import { TellabotAdapter } from './adapters/tellabot.adapter';
import { ProviderRouterService } from './provider-router.service';

@Module({
  providers: [MockProviderAdapter, SmsManAdapter, TellabotAdapter, ProviderRouterService],
  exports: [ProviderRouterService],
})
export class ProviderModule {}
