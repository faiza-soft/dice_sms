import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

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
      });
    }
    return this.transporter;
  }

  /**
   * Falls back to logging the email instead of sending when Gmail
   * credentials aren't configured — same graceful-degradation pattern as
   * PROVIDER_MODE=mock for SMS providers. Lets the whole reset flow be
   * built and tested before real credentials exist.
   *
   * Production never takes this path: `text` carries 2FA login codes,
   * email-verification codes, and password-reset tokens, so logging it
   * would put real auth secrets in plaintext logs — and the caller's flow
   * would look like it "succeeded" while nothing was actually delivered.
   * Missing credentials in production should fail loudly instead.
   */
  async sendMail(to: string, subject: string, text: string): Promise<void> {
    const transporter = this.getTransporter();
    if (!transporter) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          'Mail is not configured (GMAIL_USER/GMAIL_APP_PASSWORD unset) — cannot send in production',
        );
      }
      this.logger.warn(
        `[mail:dev-fallback] would send to ${to} — ${subject}\n${text}`,
      );
      return;
    }

    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to,
      subject,
      text,
    });
  }
}
