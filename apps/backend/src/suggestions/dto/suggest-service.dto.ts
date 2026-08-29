import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class SuggestServiceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** Public/anonymous submission — no login required, so this is just a free-text contact field, not a verified account email. */
  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  email?: string;
}
