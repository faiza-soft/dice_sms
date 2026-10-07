import axios from 'axios';
import { MailService } from './mail.service';

jest.mock('axios');

/**
 * Covers the fallback chain itself (Postmark → Resend → dev-log/throw) —
 * see the class docstring for why each rung has to be independently
 * testable.
 */
describe('MailService', () => {
  let service: MailService;
  let postMock: jest.Mock;
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env.POSTMARK_SERVER_TOKEN;
    delete process.env.POSTMARK_FROM_EMAIL;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.NODE_ENV;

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

  it('sends via Postmark when configured, without touching Resend', async () => {
    process.env.POSTMARK_SERVER_TOKEN = 'pm-token';
    process.env.POSTMARK_FROM_EMAIL = 'noreply@odosms.com';
    process.env.RESEND_API_KEY = 'also-configured';
    process.env.RESEND_FROM_EMAIL = 'also-configured@odosms.com';
    postMock.mockResolvedValue({ data: {} });

    await service.sendMail('user@example.com', 'Your code', '123456');

    expect(postMock).toHaveBeenCalledTimes(1);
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
  });

  it('propagates a Postmark API failure instead of silently falling back to Resend', async () => {
    process.env.POSTMARK_SERVER_TOKEN = 'pm-token';
    process.env.POSTMARK_FROM_EMAIL = 'noreply@odosms.com';
    process.env.RESEND_API_KEY = 'also-configured';
    process.env.RESEND_FROM_EMAIL = 'also-configured@odosms.com';
    postMock.mockRejectedValue(new Error('Invalid token'));

    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).rejects.toThrow('Invalid token');
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to Resend when Postmark is not configured', async () => {
    process.env.RESEND_API_KEY = 're_testkey';
    process.env.RESEND_FROM_EMAIL = 'sender@odosms.com';
    postMock.mockResolvedValue({ data: {} });

    await service.sendMail('user@example.com', 'Your code', '123456');

    expect(postMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      {
        from: 'sender@odosms.com',
        to: 'user@example.com',
        subject: 'Your code',
        text: '123456',
      },
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer re_testkey',
        }),
        timeout: 10_000,
      }),
    );
  });

  it('propagates a Resend API failure instead of silently falling back to the dev log', async () => {
    process.env.RESEND_API_KEY = 're_testkey';
    process.env.RESEND_FROM_EMAIL = 'sender@odosms.com';
    postMock.mockRejectedValue(new Error('Invalid API key'));

    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).rejects.toThrow('Invalid API key');
  });

  it('logs instead of sending outside production when nothing is configured', async () => {
    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).resolves.toBeUndefined();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('throws in production when nothing is configured, rather than silently dropping the email', async () => {
    process.env.NODE_ENV = 'production';

    await expect(
      service.sendMail('user@example.com', 'Your code', '123456'),
    ).rejects.toThrow('Mail is not configured');
  });
});
