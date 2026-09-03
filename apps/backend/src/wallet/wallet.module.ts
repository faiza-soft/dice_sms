import { Module } from '@nestjs/common';
import { MerchantGatewayGateway } from './gateways/merchant-gateway.gateway';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import { PendingDepositExpiryCron } from './pending-deposit-expiry.cron';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  controllers: [WalletController],
  providers: [
    WalletService,
    PendingDepositExpiryCron,
    { provide: PAYMENT_GATEWAY, useClass: MerchantGatewayGateway },
  ],
})
export class WalletModule {}
