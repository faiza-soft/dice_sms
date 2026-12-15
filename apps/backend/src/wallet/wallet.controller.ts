import {
  Body,
  Controller,
  Get,
  GoneException,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { CryptomusDepositsService } from './cryptomus-deposits.service';
import { CreateDepositDto } from './dto/create-deposit.dto';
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
    private readonly cryptomusDeposits: CryptomusDepositsService,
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
    return this.cryptomusDeposits.createDeposit(user.sub, dto.amountCents);
  }

  /** Called by Cryptomus — no JWT; the signature is checked in the service. */
  @Post('cryptomus/webhook')
  @HttpCode(200)
  async handleCryptomusWebhook(@Req() req: RawBodyRequest<Request>) {
    await this.cryptomusDeposits.handleWebhook(
      req.rawBody?.toString('utf8') ?? '',
    );
    return { ok: true };
  }

  /** Polled by AddFundsModal while the customer is paying. */
  @Get('deposit/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getDepositStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cryptomusDeposits.getDepositStatus(user.sub, id);
  }

  /**
   * The retired merchant gateway's webhook, kept so invoices created before
   * the switch to Cryptomus still credit when paid — no JWT guard.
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

  /** Lets AddFundsModal say up front when deposits are unavailable. */
  @Get('deposit-options')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getDepositOptions() {
    return { available: await this.cryptomusDeposits.isAvailable() };
  }

  @Get('manual-deposits')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  listManualDeposits(@CurrentUser() user: JwtPayload) {
    return this.manualDepositsService.listOwn(user.sub);
  }

  /** Closed: Cryptomus is the only way to deposit. Requests already submitted are still reviewed in the admin panel. */
  @Post('manual-deposits')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  createManualDeposit() {
    throw new GoneException('Manual deposits are no longer accepted.');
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
