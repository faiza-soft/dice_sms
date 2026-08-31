import { IsIn } from 'class-validator';

export class ReviewFraudFlagDto {
  @IsIn(['DISMISSED'])
  status!: 'DISMISSED';
}
