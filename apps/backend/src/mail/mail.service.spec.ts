import axios from 'axios';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('axios');
jest.mock('nodemailer');

/**
 * Covers the fallback chain itself (Postmark → Gmail → dev-log/throw) — see
 * the class docstring for why each rung has to be independently testable.
 */
describe('MailService', () => {
  let service: MailService;
  let sendMailMock: jest.Mock;
  let postMock: jest.Mock;
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env.POSTMARK_SERVER_TOKEN;
    delete process.env.POSTMARK_FROM_EMAIL;
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    delete process.env.NODE_ENV;

    sendMailMock = jest.fn().mockResolvedValue(undefined);
    (nodemailer.createTransport as jest.Mock).mockReturnValue({
      sendMail: sendMailMock,
    });
    // axios.post is jest-mocked (jest.mock('axios') above), so it never
    // touches `this` — the rule can't see that from the real module's types.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    postMock = axios.post as jest.Mock;
    postMock.mockReset();

    service = new MailService();
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('sends via Postmark when configured, without touching Gmail', async () => {
    process.env.POSTMARK_SERVER_TOKEN = 'pm-token';
    process.env.POSTMARK_FROM_EMAIL = 'noreply@odosms.com';
    process.env.GMAIL_USER = 'also-configured@gmail.com';
    process.env.GMAIL_APP_PASSWORD = 'app-pass';
    postMock.mockResolvedValue({ data: {} });

    await service.sendMail('user@example.com', 'Your code', '123456');

    expect(postMock).toHaveBeenCalledWith(
      'https://api.postmarkapp.com/email',
      expect.objectContaining({
        From: 'noreply@odosms.com',
        To: 'user@example.com',
        Subject: 'Your code',
        TextBody: '123456',
      }),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-Postmark-Server-Token': 'pm-token',
        }),
        timeout: 10_000,
      }),
    );
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('propagates a Postmark API failure instead of silently falling back to Gmail', async () => {
    process.env.POSTMARK_SERVER_TOKEN = 'pm-token';
    process.env.POSTMARK_FROM_EMAIL = 'noreply@odosms.com';
    process.env.GMAIL_USER = 'also-configured@gmail.com';
    process.env.GMAIL_APP_PASSWORD = 'app-pass';
    postMock.mockRejectedValue(new Error('Invalid token'));

    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).rejects.toThrow('Invalid token');
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('falls back to Gmail when Postmark is not configured', async () => {
    process.env.GMAIL_USER = 'sender@gmail.com';
    process.env.GMAIL_APP_PASSWORD = 'app-pass';

    await service.sendMail('user@example.com', 'Your code', '123456');

    expect(postMock).not.toHaveBeenCalled();
    expect(sendMailMock).toHaveBeenCalledWith({
      from: 'sender@gmail.com',
      to: 'user@example.com',
      subject: 'Your code',
      text: '123456',
    });
  });

  it('sets connection/greeting/socket timeouts on the Gmail transport (M-4)', async () => {
    process.env.GMAIL_USER = 'sender@gmail.com';
    process.env.GMAIL_APP_PASSWORD = 'app-pass';

    await service.sendMail('user@example.com', 'Your code', '123456');

    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 10_000,
      }),
    );
  });

  it('logs instead of sending outside production when nothing is configured', async () => {
    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).resolves.toBeUndefined();
    expect(postMock).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('throws in production when nothing is configured, rather than silently dropping the email', async () => {
    process.env.NODE_ENV = 'production';

    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).rejects.toThrow('Mail is not configured');
  });
});
