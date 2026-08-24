import { Module } from '@nestjs/common';
import { NowPaymentsGateway } from './gateways/nowpayments.gateway';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  controllers: [WalletController],
  providers: [WalletService, { provide: PAYMENT_GATEWAY, useClass: NowPaymentsGateway }],
})
export class WalletModule {}
