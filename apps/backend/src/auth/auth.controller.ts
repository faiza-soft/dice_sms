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
import { AuthService } from './auth.service';
import type { JwtPayload } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { ListQueryDto } from '../common/dto/list-query.dto';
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
  constructor(private readonly authService: AuthService) {}

  // Tighter than the app-wide 120/min default (docs/12-reference/roadmap.md
  // called this endpoint group out specifically) — mass account creation
  // is otherwise cheap at 120/min per IP.
  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  signup(@Body() dto: SignupDto, @Headers('x-client-ip') clientIp?: string) {
    return this.authService.signup(dto, clientIp);
  }

  // Standard brute-force-login mitigation — 120/min per IP was cheap
  // enough to make password guessing practical against a single account.
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // Step two of the web frontend's /login → /login/verify flow — same
  // brute-force throttle as login() itself, since this is the endpoint that
  // actually checks the 6-digit code.
  @Post('2fa/verify-login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  verifyTwoFactorLogin(@Body() dto: VerifyTwoFactorLoginDto) {
    return this.authService.verifyTwoFactorLogin(dto.pendingToken, dto.code);
  }

  // Lets /login/verify get a fresh code without going back through the
  // password step — throttled the same as verify-email/resend, for the
  // same reason (mashing this is a way to spam someone's inbox).
  @Post('2fa/resend-login-code')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resendTwoFactorLoginCode(@Body() dto: ResendTwoFactorLoginCodeDto) {
    return this.authService.resendTwoFactorLoginCode(dto.pendingToken);
  }

  // Same X-Client-IP as signup, and for the same reason — this endpoint
  // creates accounts too, so the self-referral check needs the real client
  // IP rather than the Next.js proxy's.
  @Post('google')
  @HttpCode(HttpStatus.OK)
  googleLogin(
    @Body() dto: GoogleLoginDto,
    @Headers('x-client-ip') clientIp?: string,
  ) {
    return this.authService.loginWithGoogle(dto, clientIp);
  }

  // Public and unauthenticated by necessity — it runs while someone is
  // filling in the signup form, before any account exists. Returns only a
  // boolean, and is throttled so the code space can't be swept for valid
  // ones at speed.
  @Get('referral-code/validate')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  validateReferralCode(@Query() dto: ValidateReferralCodeDto) {
    return this.authService.validateReferralCode(dto.code);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: JwtPayload) {
    return this.authService.logout(user.sub);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.authService.me(user.sub);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user.sub, dto);
  }

  @Get('referrals')
  @UseGuards(JwtAuthGuard)
  myReferrals(@CurrentUser() user: JwtPayload, @Query() query: ListQueryDto) {
    return this.authService.myReferrals(user.sub, query);
  }

  @Post('refresh')
  @UseGuards(JwtAuthGuard)
  refresh(@CurrentUser() user: JwtPayload) {
    return this.authService.refresh(user);
  }

  @Post('api-key/regenerate')
  @UseGuards(JwtAuthGuard)
  regenerateApiKey(@CurrentUser() user: JwtPayload) {
    return this.authService.regenerateApiKey(user.sub);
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
    return this.authService.updateAvatar(user.sub, file);
  }

  // Prevents email-bombing a victim address with repeated reset emails.
  @Post('forgot-password')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  // Defense-in-depth against reset-token guessing, same policy as login.
  @Post('reset-password')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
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
    return this.authService.verifyEmailByCode(user.sub, dto.code);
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
    return this.authService.resendVerificationEmail(user.sub);
  }

  // Sends the emailed confirmation code — throttled against mashing this
  // button into an inbox-flooding tool, same policy as verify-email/resend.
  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  setupTwoFactor(@CurrentUser() user: JwtPayload) {
    return this.authService.requestEnableTwoFactorCode(user.sub);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  enableTwoFactor(
    @CurrentUser() user: JwtPayload,
    @Body() dto: EnableTwoFactorDto,
  ) {
    return this.authService.enableTwoFactor(user.sub, dto);
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  disableTwoFactor(
    @CurrentUser() user: JwtPayload,
    @Body() dto: DisableTwoFactorDto,
  ) {
    return this.authService.disableTwoFactor(user.sub, dto);
  }

  @Patch('transfers-enabled')
  @UseGuards(JwtAuthGuard)
  setTransfersEnabled(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateTransfersDto,
  ) {
    return this.authService.setTransfersEnabled(user.sub, dto.enabled);
  }

  @Post('delete-account')
  @UseGuards(JwtAuthGuard)
  deleteAccount(
    @CurrentUser() user: JwtPayload,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.authService.deleteAccount(user.sub, dto);
  }
}
