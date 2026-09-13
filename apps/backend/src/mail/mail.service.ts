import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import * as nodemailer from 'nodemailer';

// Matches every other outbound integration in this codebase (provider
// adapters, MerchantGatewayGateway, WebhookDeliveryService, serverApi.ts) —
// mail sits directly in the signup/2FA/password-reset request path, so a
// hung Postmark/SMTP endpoint must not be able to hang that request (or
// hold its DB transaction context) indefinitely.
const MAIL_TIMEOUT_MS = 10_000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter | null {
    const user = process.env.GMAIL_USER;
    const pass = process.env.GMAIL_APP_PASSWORD;
    if (!user || !pass) return null;

    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
        connectionTimeout: MAIL_TIMEOUT_MS,
        greetingTimeout: MAIL_TIMEOUT_MS,
        socketTimeout: MAIL_TIMEOUT_MS,
      });
    }
    return this.transporter;
  }

  /**
   * Postmark first (real transactional provider — see
   * docs/11-maintenance/known-limitations.md), then Gmail SMTP, then a
   * dev-only log fallback. Each rung is independent of the ones below it:
   * an operator can run on Gmail alone (nothing changes for them), add
   * Postmark later without touching Gmail's config, or run neither in dev.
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

    const transporter = this.getTransporter();
    if (transporter) {
      await transporter.sendMail({
        from: process.env.GMAIL_USER,
        to,
        subject,
        text,
      });
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Mail is not configured (POSTMARK_SERVER_TOKEN, or GMAIL_USER/GMAIL_APP_PASSWORD, unset) — cannot send in production',
      );
    }
    this.logger.warn(
      `[mail:dev-fallback] would send to ${to} — ${subject}\n${text}`,
    );
  }

  /**
   * Returns false (never throws) when Postmark isn't configured, so
   * sendMail's Gmail/dev-log fallback chain keeps working unchanged. A
   * configured-but-failing Postmark call *does* throw — a silent swallow
   * there would mean a real misconfiguration (bad token, unverified
   * sender) quietly degrades to Gmail/log instead of surfacing.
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
}
