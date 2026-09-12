import { Injectable } from '@nestjs/common';
import { createHmac } from 'crypto';
import { assertPublicWebhookUrl } from './ssrf-guard';

export interface WebhookDeliveryResult {
  ok: boolean;
  status?: number;
  error?: string;
}

const DELIVERY_TIMEOUT_MS = 8_000;

/**
 * Signing + the actual outbound POST — shared by WebhookDeliveryProcessor
 * (queued, retried deliveries for real events) and WebhooksController's
 * "test" endpoint (one immediate delivery, no queue, so the UI gets a
 * result back in the same request) so both paths sign and send identically.
 */
@Injectable()
export class WebhookDeliveryService {
  sign(secret: string, rawBody: string): string {
    return createHmac('sha256', secret).update(rawBody).digest('hex');
  }

  async deliver(
    url: string,
    secret: string,
    payload: Record<string, unknown>,
  ): Promise<WebhookDeliveryResult> {
    // Re-checked here (not just at save time in WebhooksService.upsert) —
    // DNS can resolve differently between when a URL was saved and when
    // this actually runs, so trusting only the save-time check would leave
    // a DNS-rebinding-shaped gap. This runs before any network call is
    // made, so a blocked URL never actually gets contacted.
    try {
      await assertPublicWebhookUrl(url);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const body = JSON.stringify(payload);
    const signature = this.sign(secret, body);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Same "sha256=<hex hmac>" shape as GitHub/Stripe-style webhooks —
          // verify by re-computing this HMAC over the raw request body with
          // the secret shown once at setup/regeneration time.
          'X-DiceSMS-Signature': `sha256=${signature}`,
          'User-Agent': 'DiceSMS-Webhooks/1.0',
        },
        body,
        signal: controller.signal,
      });
      if (res.ok) {
        return { ok: true, status: res.status };
      }
      return {
        ok: false,
        status: res.status,
        error: `Non-2xx response: ${res.status}`,
      };
    } catch (err) {
      const error =
        err instanceof Error && err.name === 'AbortError'
          ? 'Request timed out'
          : String(err);
      return { ok: false, error };
    } finally {
      clearTimeout(timeout);
    }
  }
}
