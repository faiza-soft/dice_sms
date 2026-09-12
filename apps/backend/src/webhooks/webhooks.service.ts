import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { assertPublicWebhookUrl } from './ssrf-guard';

/**
 * One webhook per user — the Profile page exposes a single "Instant SMS
 * Webhook URL" field, not a list, and Webhook.userId now carries a real
 * @@unique constraint (migration 20260831134029) enforcing that at the DB
 * level — a genuine `upsert()` below, not find-then-create/update, which a
 * race between two concurrent PUT /webhooks/me requests could previously
 * have slipped past into two rows for the same user.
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
  async findMine(userId: string): Promise<{
    hasWebhook: boolean;
    url: string | null;
    isActive: boolean;
    createdAt: Date | null;
  }> {
    const webhook = await this.prisma.webhook.findUnique({
      where: { userId },
      select: { url: true, isActive: true, createdAt: true },
    });
    if (!webhook)
      return { hasWebhook: false, url: null, isActive: false, createdAt: null };
    return { hasWebhook: true, ...webhook };
  }

  /**
   * Creates the user's webhook, or replaces its URL and rotates the secret
   * if one already exists — atomically, via the DB's own unique constraint
   * rather than a separate find. Rejects a URL pointing at an internal/
   * private address (SSRF) here for fail-fast UX — WebhookDeliveryService
   * re-checks this at actual send time regardless, since that's the check
   * that's actually load-bearing (DNS can answer differently later).
   */
  async upsert(userId: string, url: string) {
    try {
      await assertPublicWebhookUrl(url);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : String(err),
      );
    }

    const secret = generateSecret();
    await this.prisma.webhook.upsert({
      where: { userId },
      create: { userId, url, secretHash: secret, isActive: true },
      update: { url, secretHash: secret, isActive: true },
    });
    return { url, secret };
  }

  async regenerateSecret(userId: string) {
    const secret = generateSecret();
    try {
      await this.prisma.webhook.update({
        where: { userId },
        data: { secretHash: secret },
      });
    } catch (err) {
      throw isRecordNotFound(err)
        ? new NotFoundException('No webhook configured yet')
        : err;
    }
    return { secret };
  }

  async setActive(userId: string, isActive: boolean) {
    try {
      await this.prisma.webhook.update({
        where: { userId },
        data: { isActive },
      });
    } catch (err) {
      throw isRecordNotFound(err)
        ? new NotFoundException('No webhook configured yet')
        : err;
    }
    return { isActive };
  }

  async remove(userId: string) {
    try {
      await this.prisma.webhook.delete({ where: { userId } });
    } catch (err) {
      if (!isRecordNotFound(err)) throw err; // already gone — deleting a non-existent webhook is a no-op, not an error
    }
    return { success: true };
  }

  /** Full row including the signing secret — only ever used server-side (delivery + the test endpoint), never returned to a client as-is. */
  async findMineForDelivery(userId: string) {
    return this.prisma.webhook.findFirst({ where: { userId, isActive: true } });
  }
}

/** Prisma's error code for "the record you tried to update/delete by a unique where clause doesn't exist". */
function isRecordNotFound(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025'
  );
}

function generateSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}
