import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { hashApiKey } from './auth.helpers';

@Injectable()
export class ApiKeyService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the new key exactly once — only its hash is ever persisted. */
  async regenerateApiKey(userId: string): Promise<{ apiKey: string }> {
    const apiKey = `odosms_${randomBytes(24).toString('hex')}`;
    await this.prisma.user.update({
      where: { id: userId },
      data: { apiKeyHash: hashApiKey(apiKey) },
    });
    return { apiKey };
  }

  async findByApiKey(rawKey: string) {
    return this.prisma.user.findUnique({
      where: { apiKeyHash: hashApiKey(rawKey) },
    });
  }
}
