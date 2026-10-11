import { Injectable } from '@nestjs/common';
import { createHmac } from 'crypto';
import { Agent, fetch as undiciFetch } from 'undici';
import {
  resolvePinnedWebhookTarget,
  ResolvedWebhookTarget,
} from './ssrf-guard';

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
    let target: ResolvedWebhookTarget;
    try {
      target = await resolvePinnedWebhookTarget(url);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const body = JSON.stringify(payload);
    const signature = this.sign(secret, body);

    // Pins the outbound connection to the exact IP just validated above —
    // this `lookup` hook is consulted instead of a fresh DNS query, closing
    // the rebinding window a second, independent resolution at connect time
    // would otherwise leave open (see ssrf-guard.ts). The request URL/Host
    // header and TLS SNI are untouched, so this only changes which address
    // the socket actually connects to.
    //
    // Node's Happy Eyeballs connect path (net.connect's default
    // autoSelectFamily since Node 18+) calls this with `options.all: true`
    // and expects an address array back, not the single-address
    // `(err, address, family)` form dns.lookup's callback normally uses —
    // confirmed live: the single-address form throws
    // ERR_INVALID_IP_ADDRESS ("Invalid IP address: undefined") deep inside
    // net's lookupAndConnectMultiple. Both forms are handled here.
    const dispatcher = new Agent({
      connect: {
        lookup: (_hostname, options, callback) => {
          if (options?.all) {
            callback(null, [{ address: target.ip, family: target.family }]);
          } else {
            callback(null, target.ip, target.family);
          }
        },
      },
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
    try {
      const res = await undiciFetch(url, {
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
        dispatcher,
        // Never auto-follow — undici's default ("follow") would connect to
        // wherever the receiver's own server points next, with none of the
        // SSRF validation above re-run against it. The `lookup` hook above
        // doesn't close this itself: Node's net.connect only consults a
        // custom `lookup` for a hostname target, so a redirect straight to a
        // literal internal/metadata IP (e.g. 169.254.169.254) skips it
        // entirely and connects there directly. A legitimate webhook
        // receiver has no reason to redirect a POST anyway, so a redirect is
        // treated as a failed delivery rather than something worth the
        // complexity (and renewed SSRF exposure) of re-validating per hop.
        redirect: 'manual',
      });
      if (res.ok) {
        return { ok: true, status: res.status };
      }
      if (res.status >= 300 && res.status < 400) {
        return {
          ok: false,
          status: res.status,
          error: 'Redirect responses are not followed (SSRF protection).',
        };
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
      await dispatcher.close();
    }
  }
}
