import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

/** The only pay currencies NOWPaymentsGateway actually supports right now — keep in sync with nowpayments.gateway.ts. */
export const DEPOSIT_CURRENCIES = ['usdttrc20', 'btc'] as const;
export type DepositCurrency = (typeof DEPOSIT_CURRENCIES)[number];

export class CreateDepositDto {
  @IsInt()
  @Min(500) // $5.00 minimum — matches the Add Funds modal's stated minimum
  amountCents!: number;

  @IsOptional()
  @IsIn(DEPOSIT_CURRENCIES)
  payCurrency?: DepositCurrency;
}
