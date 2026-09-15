import { Module } from '@nestjs/common';
import { DurianRcsAdapter } from './adapters/durianrcs.adapter';
import { GetatextAdapter } from './adapters/getatext.adapter';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';
import { TellabotAdapter } from './adapters/tellabot.adapter';
import { ProviderRouterService } from './provider-router.service';

@Module({
  providers: [
    MockProviderAdapter,
    SmsManAdapter,
    TellabotAdapter,
    GetatextAdapter,
    DurianRcsAdapter,
    ProviderRouterService,
  ],
  exports: [ProviderRouterService],
})
export class ProviderModule {}
