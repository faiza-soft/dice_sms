import { IsIn } from 'class-validator';

export class ReviewSuggestionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';
}
