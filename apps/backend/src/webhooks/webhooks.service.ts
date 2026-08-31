import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * One webhook per user — the Profile page exposes a single "Instant SMS
 * Webhook URL" field, not a list, and the `Webhook` table has no unique
 * constraint on userId to enforce that at the DB level, so every method
 * here goes through findFirst-by-userId rather than a real upsert.
 *
 * Webhook.secretHash isn't actually hashed, despite the name — same
 * pattern already established by ProviderAccount.apiKeyEncrypted (also
 * plaintext despite its name, see admin-providers.service.ts): the raw
 * value has to be re-readable to HMAC-sign every outbound delivery, which
 * a one-way hash can't support. It's just never `select`ed back out to a
 * client except immediately after being (re)generated.
 */
@Injectable()
export class WebhooksService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A consistent { hasWebhook, ... } shape rather than returning `null`
   * directly when none exists — Nest/Express can send an empty response
   * body (not even the literal text "null") for a bare null return in some
   * configurations, which res.json() on the frontend then fails to parse.
   */
  async findMine(userId: string): Promise<{ hasWebhook: boolean; url: string | null; isActive: boolean; createdAt: Date | null }> {
    const webhook = await this.prisma.webhook.findFirst({
      where: { userId },
      select: { url: true, isActive: true, createdAt: true },
    });
    if (!webhook) return { hasWebhook: false, url: null, isActive: false, createdAt: null };
    return { hasWebhook: true, ...webhook };
  }

  /** Creates the user's webhook, or replaces its URL and rotates the secret if one already exists. */
  async upsert(userId: string, url: string) {
    const existing = await this.prisma.webhook.findFirst({ where: { userId } });
    const secret = generateSecret();

    if (existing) {
      await this.prisma.webhook.update({
        where: { id: existing.id },
        data: { url, secretHash: secret, isActive: true },
      });
    } else {
      await this.prisma.webhook.create({
        data: { userId, url, secretHash: secret, isActive: true },
      });
    }

    return { url, secret };
  }

  async regenerateSecret(userId: string) {
    const existing = await this.prisma.webhook.findFirst({ where: { userId } });
    if (!existing) throw new NotFoundException('No webhook configured yet');

    const secret = generateSecret();
    await this.prisma.webhook.update({ where: { id: existing.id }, data: { secretHash: secret } });
    return { secret };
  }

  async setActive(userId: string, isActive: boolean) {
    const existing = await this.prisma.webhook.findFirst({ where: { userId } });
    if (!existing) throw new NotFoundException('No webhook configured yet');

    await this.prisma.webhook.update({ where: { id: existing.id }, data: { isActive } });
    return { isActive };
  }

  async remove(userId: string) {
    const existing = await this.prisma.webhook.findFirst({ where: { userId } });
    if (!existing) return { success: true };

    await this.prisma.webhook.delete({ where: { id: existing.id } });
    return { success: true };
  }

  /** Full row including the signing secret — only ever used server-side (delivery + the test endpoint), never returned to a client as-is. */
  async findMineForDelivery(userId: string) {
    return this.prisma.webhook.findFirst({ where: { userId, isActive: true } });
  }
}

function generateSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}
