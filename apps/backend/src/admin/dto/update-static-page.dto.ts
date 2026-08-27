import { IsString, MaxLength } from 'class-validator';

export class UpdateStaticPageDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(50000)
  content!: string;
}
