import { IsEmail } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class GrantAdminDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;
}
