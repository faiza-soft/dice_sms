import {
  Body,
  Controller,
  Get,
  Headers,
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
import { CreateDepositDto } from './dto/create-deposit.dto';
import { GetTransactionsQueryDto } from './dto/get-transactions-query.dto';
import { TransferDto } from './dto/transfer.dto';
import { WalletService } from './wallet.service';

@ApiTags('wallet')
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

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
