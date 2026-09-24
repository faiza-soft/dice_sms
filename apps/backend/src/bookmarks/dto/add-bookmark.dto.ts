import { IsString, MaxLength } from 'class-validator';

export class AddBookmarkDto {
  @IsString()
  @MaxLength(64)
  serviceCode!: string;
}
