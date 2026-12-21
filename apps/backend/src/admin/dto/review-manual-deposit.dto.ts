import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ReviewManualDepositDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  /** Shown to the customer, and recorded on the request — mandatory in practice for a rejection, but not enforced server-side to keep this one DTO shared by both decisions. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /** Only read on an APPROVED decision — lets an admin correct the credited amount (e.g. the real on-chain amount was lower than claimed) instead of always trusting claimedAmountCents. Omit to credit the claimed amount unchanged. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  approvedAmountCents?: number;
}
