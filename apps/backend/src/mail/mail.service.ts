import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

// Matches every other outbound integration in this codebase (provider
// adapters, MerchantGatewayGateway, WebhookDeliveryService, serverApi.ts) —
// mail sits directly in the signup/2FA/password-reset request path, so a
// hung Postmark/Resend endpoint must not be able to hang that request (or
// hold its DB transaction context) indefinitely.
const MAIL_TIMEOUT_MS = 10_000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  /**
   * Postmark first (real transactional provider — see
   * docs/11-maintenance/known-limitations.md), then Resend, then a dev-only
   * log fallback. Each rung is independent of the ones below it: an
   * operator can run on Resend alone (nothing changes for them), add
   * Postmark later without touching Resend's config, or run neither in dev.
   *
   * Production never falls all the way through to the log line: `text`
   * carries 2FA login codes, email-verification codes, and password-reset
   * tokens, so logging it would put real auth secrets in plaintext logs —
   * and the caller's flow would look like it "succeeded" while nothing was
   * actually delivered. Missing credentials in production fails loudly
   * instead.
   */
  async sendMail(to: string, subject: string, text: string): Promise<void> {
    if (await this.trySendViaPostmark(to, subject, text)) return;
    if (await this.trySendViaResend(to, subject, text)) return;

    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Mail is not configured (POSTMARK_SERVER_TOKEN, or RESEND_API_KEY/RESEND_FROM_EMAIL, unset) — cannot send in production',
      );
    }
    this.logger.warn(
      `[mail:dev-fallback] would send to ${to} — ${subject}\n${text}`,
    );
  }

  /**
   * Returns false (never throws) when Postmark isn't configured, so
   * sendMail's Resend/dev-log fallback chain keeps working unchanged. A
   * configured-but-failing Postmark call *does* throw — a silent swallow
   * there would mean a real misconfiguration (bad token, unverified
   * sender) quietly degrades to Resend/log instead of surfacing.
   */
  private async trySendViaPostmark(
    to: string,
    subject: string,
    text: string,
  ): Promise<boolean> {
    const token = process.env.POSTMARK_SERVER_TOKEN;
    const from = process.env.POSTMARK_FROM_EMAIL;
    if (!token || !from) return false;

    await axios.post(
      'https://api.postmarkapp.com/email',
      {
        From: from,
        To: to,
        Subject: subject,
        TextBody: text,
        MessageStream: 'outbound',
      },
      {
        headers: {
          Accept: 'application/json',
          'X-Postmark-Server-Token': token,
        },
        timeout: MAIL_TIMEOUT_MS,
      },
    );
    return true;
  }

  /**
   * Returns false (never throws) when Resend isn't configured, so
   * sendMail's dev-log fallback keeps working unchanged. A
   * configured-but-failing Resend call *does* throw — same reasoning as
   * trySendViaPostmark above: a real misconfiguration (bad key, unverified
   * domain) must surface, not quietly degrade to the dev-log line.
   */
  private async trySendViaResend(
    to: string,
    subject: string,
    text: string,
  ): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) return false;

    await axios.post(
      'https://api.resend.com/emails',
      { from, to, subject, text },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: MAIL_TIMEOUT_MS,
      },
    );
    return true;
  }
}
