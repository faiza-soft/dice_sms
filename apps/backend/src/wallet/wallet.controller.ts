import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { CreateDepositDto } from './dto/create-deposit.dto';
import { CreateManualDepositDto } from './dto/create-manual-deposit.dto';
import { GetTransactionsQueryDto } from './dto/get-transactions-query.dto';
import { TransferDto } from './dto/transfer.dto';
import { ManualDepositsService } from './manual-deposits.service';
import { WalletService } from './wallet.service';

@ApiTags('wallet')
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly manualDepositsService: ManualDepositsService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getWallet(@CurrentUser() user: JwtPayload) {
    return this.walletService.getWallet(user.sub);
  }

  @Get('transactions')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getTransactionHistory(
    @CurrentUser() user: JwtPayload,
    @Query() query: GetTransactionsQueryDto,
  ) {
    return this.walletService.getTransactionHistory(user.sub, query, query.tab);
  }

  // Same rationale as transfer() below — creates a real gateway invoice per
  // call, so it needs a lower ceiling than ordinary read/write traffic.
  @Post('deposit')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createDeposit(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateDepositDto,
  ) {
    return this.walletService.createDeposit(user.sub, dto.amountCents);
  }

  /**
   * Called by the payment gateway itself, not the frontend — no JWT guard.
   * Requires `rawBody: true` in main.ts's NestFactory.create() options so
   * the signature can be verified against the exact bytes the gateway sent.
   */
  @Post('deposit/webhook')
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-gateway-signature') signature?: string,
  ) {
    const rawBody = req.rawBody?.toString('utf8') ?? '';
    return this.walletService.handleDepositWebhook(rawBody, signature);
  }

  /** What AddFundsModal needs up front to decide automatic-vs-manual rendering — see ManualDepositsService.getDepositOptions. */
  @Get('deposit-options')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getDepositOptions() {
    return this.manualDepositsService.getDepositOptions();
  }

  @Get('manual-deposits')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  listManualDeposits(@CurrentUser() user: JwtPayload) {
    return this.manualDepositsService.listOwn(user.sub);
  }

  @Post('manual-deposits/upload-proof')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadProof(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.manualDepositsService.uploadProofImage(file);
  }

  // Same rationale as deposit() above — a real, reviewable claim per call.
  @Post('manual-deposits')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createManualDeposit(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateManualDepositDto,
  ) {
    return this.manualDepositsService.create(user.sub, dto);
  }

  // Tighter than the app-wide 120/min default (docs/12-reference/roadmap.md
  // called this out specifically) — moving real money to another account
  // warrants a lower ceiling than ordinary read/write traffic.
  @Post('transfer')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  transfer(@CurrentUser() user: JwtPayload, @Body() dto: TransferDto) {
    return this.walletService.transfer(user.sub, dto.toEmail, dto.amountCents);
  }
}
