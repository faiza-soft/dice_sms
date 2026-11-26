import { IsInt, IsString, IsUUID, IsUrl, Max, MaxLength, Min } from 'class-validator';

export class CreateManualDepositDto {
  @IsUUID()
  networkId!: string;

  @IsInt()
  @Min(500) // $5.00 minimum — matches the automatic deposit flow's own floor
  @Max(2_147_483_647)
  claimedAmountCents!: number;

  /** On-chain transaction hash/ID — lets an admin look the payment up directly on a block explorer. */
  @IsString()
  @MaxLength(200)
  txId!: string;

  /** Set via the dedicated upload-proof endpoint first, then passed in here — same two-step pattern as the admin's own QR-image upload. */
  @IsUrl()
  @MaxLength(2000)
  proofImageUrl!: string;
}
