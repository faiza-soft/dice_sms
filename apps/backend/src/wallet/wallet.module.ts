import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { MerchantGatewayGateway } from './gateways/merchant-gateway.gateway';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import { ManualDepositsService } from './manual-deposits.service';
import { PendingDepositExpiryCron } from './pending-deposit-expiry.cron';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  imports: [UploadsModule],
  controllers: [WalletController],
  providers: [
    WalletService,
    ManualDepositsService,
    PendingDepositExpiryCron,
    { provide: PAYMENT_GATEWAY, useClass: MerchantGatewayGateway },
  ],
})
export class WalletModule {}
