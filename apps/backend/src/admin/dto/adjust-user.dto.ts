import { IsBoolean, IsInt, IsOptional } from 'class-validator';

export class AdjustUserDto {
  /** Positive to credit, negative to debit — always logged as an admin-adjustment Transaction. */
  @IsOptional()
  @IsInt()
  balanceAdjustmentCents?: number;

  @IsOptional()
  @IsBoolean()
  isBanned?: boolean;

  @IsOptional()
  @IsInt()
  rentalLimit?: number;

  @IsOptional()
  @IsBoolean()
  transfersEnabled?: boolean;
}
