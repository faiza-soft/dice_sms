import { IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';

export class ResolveDepositReviewDto {
  @IsIn(['CREDIT', 'REJECT'])
  decision!: 'CREDIT' | 'REJECT';

  @ValidateIf((dto: ResolveDepositReviewDto) => dto.decision === 'CREDIT')
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  creditCents?: number;
}
