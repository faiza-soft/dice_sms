import { Module } from '@nestjs/common';
import { CryptomusDepositsService } from './cryptomus-deposits.service';
import { CryptomusClient } from './gateways/cryptomus.client';
import { MerchantGatewayGateway } from './gateways/merchant-gateway.gateway';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import { ManualDepositsService } from './manual-deposits.service';
import { PendingDepositExpiryCron } from './pending-deposit-expiry.cron';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  controllers: [WalletController],
  providers: [
    WalletService,
    CryptomusClient,
    CryptomusDepositsService,
    ManualDepositsService,
    PendingDepositExpiryCron,
    // Retired: only settles webhooks for invoices created before Cryptomus.
    { provide: PAYMENT_GATEWAY, useClass: MerchantGatewayGateway },
  ],
  exports: [CryptomusClient, CryptomusDepositsService],
})
export class WalletModule {}
