import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGatewayConfig } from '@prisma/client';
import {
  encryptSecret,
  resolveCredentialsEncryptionKey,
} from '../common/crypto/secret-cipher';
import { PrismaService } from '../prisma/prisma.service';
import {
  creditDeposit,
  CRYPTOMUS,
  CryptomusDepositsService,
} from '../wallet/cryptomus-deposits.service';
import {
  CryptomusClient,
  CryptomusRejectedError,
} from '../wallet/gateways/cryptomus.client';
import { AdminAuditService } from './admin-audit.service';
import { ResolveDepositReviewDto } from './dto/resolve-deposit-review.dto';
import { UpdateCryptomusConfigDto } from './dto/update-cryptomus-config.dto';

@Injectable()
export class AdminPaymentGatewaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AdminAuditService,
    private readonly client: CryptomusClient,
    private readonly deposits: CryptomusDepositsService,
  ) {}

  async getConfig() {
    return toView(
      await this.prisma.paymentGatewayConfig.findUnique({
        where: { id: CRYPTOMUS },
      }),
    );
  }

  /** New credentials are untested ones, so any change also switches the gateway off until they pass a test. */
  async updateConfig(adminId: string, dto: UpdateCryptomusConfigDto) {
    if (!dto.merchantId && !dto.apiKey) {
      throw new BadRequestException('Enter a Merchant ID or an API key');
    }
    const data = {
      ...(dto.merchantId && { merchantId: dto.merchantId }),
      ...(dto.apiKey && {
        apiKeyEncrypted: encryptSecret(
          dto.apiKey,
          resolveCredentialsEncryptionKey(this.config),
        ),
      }),
      isActive: false,
      verifiedAt: null,
    };
    const row = await this.prisma.paymentGatewayConfig.upsert({
      where: { id: CRYPTOMUS },
      update: data,
      create: { id: CRYPTOMUS, ...data },
    });
    // Records that the key changed, never the key itself.
    await this.audit.log(adminId, 'paymentGateway.update', CRYPTOMUS, {
      merchantId: row.merchantId,
      apiKeyChanged: !!dto.apiKey,
    });
    return toView(row);
  }

  async testConnection(adminId: string) {
    const before = await this.prisma.paymentGatewayConfig.findUnique({
      where: { id: CRYPTOMUS },
    });
    const creds = await this.deposits.getCredentials();
    if (!before || !creds) {
      throw new BadRequestException(
        'Save your Merchant ID and API key before testing',
      );
    }
    try {
      await this.client.testConnection(creds);
    } catch (err) {
      if (err instanceof CryptomusRejectedError) {
        throw new BadRequestException(
          `Cryptomus rejected these credentials: ${err.message}`,
        );
      }
      throw err;
    }
    // Only if they're still the credentials that were just tested.
    await this.prisma.paymentGatewayConfig.updateMany({
      where: {
        id: CRYPTOMUS,
        merchantId: before.merchantId,
        apiKeyEncrypted: before.apiKeyEncrypted,
      },
      data: { verifiedAt: new Date() },
    });
    await this.audit.log(adminId, 'paymentGateway.test', CRYPTOMUS);
    return this.getConfig();
  }

  async setActive(adminId: string, isActive: boolean) {
    const changed = await this.prisma.paymentGatewayConfig.updateMany({
      where: {
        id: CRYPTOMUS,
        ...(isActive && { verifiedAt: { not: null } }),
      },
      data: { isActive },
    });
    if (isActive && changed.count === 0) {
      throw new BadRequestException(
        'Run a successful connection test before turning Cryptomus on',
      );
    }
    await this.audit.log(adminId, 'paymentGateway.setActive', CRYPTOMUS, {
      isActive,
    });
    return this.getConfig();
  }

  listReviews() {
    return this.prisma.pendingDeposit.findMany({
      where: { gateway: CRYPTOMUS, status: 'REVIEW' },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: {
        id: true,
        gatewayPaymentId: true,
        amountCents: true,
        reportedAmountCents: true,
        createdAt: true,
        user: { select: { email: true } },
      },
    });
  }

  async resolveReview(
    adminId: string,
    id: string,
    dto: ResolveDepositReviewDto,
  ) {
    const deposit = await this.prisma.pendingDeposit.findUnique({
      where: { id },
    });
    if (!deposit || deposit.gateway !== CRYPTOMUS) {
      throw new NotFoundException('Deposit not found');
    }
    const creditCents = dto.decision === 'CREDIT' ? (dto.creditCents ?? 0) : 0;

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.pendingDeposit.updateMany({
        where: { id, status: 'REVIEW' },
        data: {
          status: creditCents > 0 ? 'FINISHED' : 'FAILED',
          creditedAmountCents: creditCents || null,
          reviewedAt: new Date(),
          reviewedByAdminId: adminId,
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This deposit was already reviewed');
      }
      if (creditCents > 0) {
        await creditDeposit(tx, deposit, creditCents, {
          reviewed: true,
          invoicedAmountCents: deposit.amountCents,
        });
      }
      await this.audit.logDurable(
        tx,
        adminId,
        creditCents > 0 ? 'deposit.review.credit' : 'deposit.review.reject',
        id,
        {
          invoicedCents: deposit.amountCents,
          reportedCents: deposit.reportedAmountCents,
          creditedCents: creditCents,
        },
      );
    });
    return { ok: true };
  }
}

/** The API key never leaves the server — the UI only learns whether one is saved. */
function toView(row: PaymentGatewayConfig | null) {
  return {
    isActive: row?.isActive ?? false,
    merchantId: row?.merchantId ?? '',
    hasApiKey: !!row?.apiKeyEncrypted,
    verifiedAt: row?.verifiedAt ?? null,
  };
}
