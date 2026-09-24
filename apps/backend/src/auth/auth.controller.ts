import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { ApiKeyService } from './api-key.service';
import { resolveInternalProxySecret } from './internal-proxy-secret';
import { EmailVerificationService } from './email-verification.service';
import { PasswordResetService } from './password-reset.service';
import { ProfileService } from './profile.service';
import { SessionService } from './session.service';
import { TwoFactorService } from './two-factor.service';
import type { JwtPayload } from './jwt-payload';
import { CurrentUser } from './decorators/current-user.decorator';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { DisableTwoFactorDto } from './dto/disable-two-factor.dto';
import { EnableTwoFactorDto } from './dto/enable-two-factor.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { SignupDto } from './dto/signup.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateTransfersDto } from './dto/update-transfers.dto';
import { ResendTwoFactorLoginCodeDto } from './dto/resend-two-factor-login-code.dto';
import { ValidateReferralCodeDto } from './dto/validate-referral-code.dto';
import { VerifyTwoFactorLoginDto } from './dto/verify-two-factor-login.dto';
import { VerifyEmailCodeDto } from './dto/verify-email-code.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly session: SessionService,
    private readonly twoFactor: TwoFactorService,
    private readonly passwordReset: PasswordResetService,
    private readonly emailVerification: EmailVerificationService,
    private readonly apiKey: ApiKeyService,
    private readonly profile: ProfileService,
    private readonly config: ConfigService,
  ) {}

  /**
   * X-Client-IP is only trustworthy when it came from this app's own
   * Next.js proxy, which sends X-Internal-Proxy-Secret alongside it — a
   * caller hitting this backend directly (it's reachable on its own port,
   * not solely through the frontend) could otherwise set an arbitrary
   * X-Client-IP to dodge SessionService.resolveReferral()'s self-referral
   * check. A missing/mismatched secret means "treat as unknown", the same
   * as a direct-against-the-API dev call already does — not a hard
   * rejection of the signup/login itself.
   */
  private resolveTrustedClientIp(
    clientIp: string | undefined,
    proxySecret: string | undefined,
  ): string | undefined {
    if (!clientIp || !proxySecret) return undefined;
    const expected = Buffer.from(resolveInternalProxySecret(this.config));
    const actual = Buffer.from(proxySecret);
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      return undefined;
    }
    return clientIp;
  }

  // Tighter than the app-wide 120/min default (docs/12-reference/roadmap.md
  // called this endpoint group out specifically) — mass account creation
  // is otherwise cheap at 120/min per IP.
  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  signup(
    @Body() dto: SignupDto,
    @Headers('x-client-ip') clientIp?: string,
    @Headers('x-internal-proxy-secret') proxySecret?: string,
  ) {
    return this.session.signup(
      dto,
      this.resolveTrustedClientIp(clientIp, proxySecret),
    );
  }

  // Standard brute-force-login mitigation — 120/min per IP was cheap
  // enough to make password guessing practical against a single account.
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.session.login(dto);
  }

  // Step two of the web frontend's /login → /login/verify flow — same
  // brute-force throttle as login() itself, since this is the endpoint that
  // actually checks the 6-digit code.
  @Post('2fa/verify-login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyTwoFactorLogin(@Body() dto: VerifyTwoFactorLoginDto) {
    return this.twoFactor.verifyTwoFactorLogin(dto.pendingToken, dto.code);
  }

  // Lets /login/verify get a fresh code without going back through the
  // password step — throttled the same as verify-email/resend, for the
  // same reason (mashing this is a way to spam someone's inbox).
  @Post('2fa/resend-login-code')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resendTwoFactorLoginCode(@Body() dto: ResendTwoFactorLoginCodeDto) {
    return this.twoFactor.resendTwoFactorLoginCode(dto.pendingToken);
  }

  // Same X-Client-IP + X-Internal-Proxy-Secret as signup, and for the same
  // reason — this endpoint creates accounts too, so the self-referral check
  // needs the real, trusted client IP rather than the Next.js proxy's. Same
  // brute-force throttle as login(), since this also verifies a credential.
  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  googleLogin(
    @Body() dto: GoogleLoginDto,
    @Headers('x-client-ip') clientIp?: string,
    @Headers('x-internal-proxy-secret') proxySecret?: string,
  ) {
    return this.session.loginWithGoogle(
      dto,
      this.resolveTrustedClientIp(clientIp, proxySecret),
    );
  }

  // Public and unauthenticated by necessity — it runs while someone is
  // filling in the signup form, before any account exists. Returns only a
  // boolean, and is throttled so the code space can't be swept for valid
  // ones at speed.
  @Get('referral-code/validate')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  validateReferralCode(@Query() dto: ValidateReferralCodeDto) {
    return this.session.validateReferralCode(dto.code);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: JwtPayload) {
    return this.session.logout(user.sub);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.profile.me(user.sub);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profile.updateProfile(user.sub, dto);
  }

  @Get('referrals')
  @UseGuards(JwtAuthGuard)
  myReferrals(@CurrentUser() user: JwtPayload, @Query() query: ListQueryDto) {
    return this.profile.myReferrals(user.sub, query);
  }

  @Post('refresh')
  @UseGuards(JwtAuthGuard)
  refresh(@CurrentUser() user: JwtPayload) {
    return this.session.refresh(user);
  }

  @Post('api-key/regenerate')
  @UseGuards(JwtAuthGuard)
  regenerateApiKey(@CurrentUser() user: JwtPayload) {
    return this.apiKey.regenerateApiKey(user.sub);
  }

  @Post('avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  updateAvatar(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.profile.updateAvatar(user.sub, file);
  }

  // Prevents email-bombing a victim address with repeated reset emails.
  @Post('forgot-password')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.passwordReset.forgotPassword(dto);
  }

  // Defense-in-depth against reset-token guessing, same policy as login.
  @Post('reset-password')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.passwordReset.resetPassword(dto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.emailVerification.verifyEmail(dto);
  }

  // Six digits is a small space, so this is throttled harder than the
  // link-based route above — the link's own token is long and random enough
  // not to need it.
  @Post('verify-email/code')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyEmailByCode(
    @CurrentUser() user: JwtPayload,
    @Body() dto: VerifyEmailCodeDto,
  ) {
    return this.emailVerification.verifyEmailByCode(user.sub, dto.code);
  }

  // Self-service from the profile page's "Unverified" badge — tighter than
  // forgot-password since it's a single fixed recipient (the caller's own
  // account), not attacker-suppliable, but still throttled against
  // email-bombing your own inbox by mashing the button.
  @Post('verify-email/resend')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resendVerificationEmail(@CurrentUser() user: JwtPayload) {
    return this.emailVerification.resendVerificationEmail(user.sub);
  }

  // Sends the emailed confirmation code — throttled against mashing this
  // button into an inbox-flooding tool, same policy as verify-email/resend.
  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  setupTwoFactor(@CurrentUser() user: JwtPayload) {
    return this.twoFactor.requestEnableTwoFactorCode(user.sub);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  enableTwoFactor(
    @CurrentUser() user: JwtPayload,
    @Body() dto: EnableTwoFactorDto,
  ) {
    return this.twoFactor.enableTwoFactor(user.sub, dto);
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  disableTwoFactor(
    @CurrentUser() user: JwtPayload,
    @Body() dto: DisableTwoFactorDto,
  ) {
    return this.twoFactor.disableTwoFactor(user.sub, dto);
  }

  @Patch('transfers-enabled')
  @UseGuards(JwtAuthGuard)
  setTransfersEnabled(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateTransfersDto,
  ) {
    return this.profile.setTransfersEnabled(user.sub, dto.enabled);
  }

  // Same throttle policy as reset-password — defense-in-depth against
  // current-password guessing, even though this already requires a valid
  // session token.
  @Post('change-password')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.session.changePassword(user.sub, dto);
  }

  @Post('delete-account')
  @UseGuards(JwtAuthGuard)
  deleteAccount(
    @CurrentUser() user: JwtPayload,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.session.deleteAccount(user.sub, dto);
  }
}
