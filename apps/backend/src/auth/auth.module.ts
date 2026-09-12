import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { ApiKeyService } from './api-key.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordResetService } from './password-reset.service';
import { ProfileService } from './profile.service';
import { SessionService } from './session.service';
import { TwoFactorService } from './two-factor.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { resolveJwtSecret } from './jwt-secret';
import { MailModule } from '../mail/mail.module';
import { UploadsModule } from '../uploads/uploads.module';

@Module({
  imports: [
    PassportModule,
    MailModule,
    UploadsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtSecret(config),
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    SessionService,
    TwoFactorService,
    PasswordResetService,
    EmailVerificationService,
    ApiKeyService,
    ProfileService,
    JwtStrategy,
  ],
  exports: [
    SessionService,
    TwoFactorService,
    PasswordResetService,
    EmailVerificationService,
    ApiKeyService,
    ProfileService,
  ],
})
export class AuthModule {}
