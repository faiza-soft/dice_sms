import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { MerchantGatewayGateway } from './merchant-gateway.gateway';

/**
 * parseWebhook is the signature-verification boundary for inbound deposit
 * IPNs — this covers the reject paths and that a malformed-but-signed body
 * comes back as a clean 400 (not an unhandled JSON.parse throw → 500, which
 * the gateway would then retry forever).
 */
describe('MerchantGatewayGateway.parseWebhook', () => {
  const WEBHOOK_SECRET = 'test-webhook-secret';
  let gateway: MerchantGatewayGateway;

  const sign = (body: string) =>
    crypto.createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');

  beforeEach(() => {
    const config = {
      get: (key: string, fallback = '') =>
        key === 'MERCHANT_GATEWAY_WEBHOOK_SECRET' ? WEBHOOK_SECRET : fallback,
    } as unknown as ConfigService;
    gateway = new MerchantGatewayGateway(config);
  });

  it('rejects a body with no signature header', () => {
    expect(() => gateway.parseWebhook('{}', undefined)).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a body whose signature does not match', () => {
    const body = JSON.stringify({
      invoiceNo: 'A',
      status: 'paid',
      amountUsd: 5,
    });
    expect(() => gateway.parseWebhook(body, 'deadbeef')).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a validly-signed but non-JSON body with a 400, not a 500', () => {
    expect(() => gateway.parseWebhook('', sign(''))).toThrow(
      BadRequestException,
    );
    expect(() => gateway.parseWebhook('{oops', sign('{oops'))).toThrow(
      BadRequestException,
    );
  });

  it('rejects a validly-signed JSON body that has no invoiceNo', () => {
    const body = JSON.stringify({ status: 'paid', amountUsd: 5 });
    expect(() => gateway.parseWebhook(body, sign(body))).toThrow(
      BadRequestException,
    );
  });

  it('parses a well-formed signed payload and maps the status', () => {
    const body = JSON.stringify({
      invoiceNo: 'INV-1',
      status: 'paid',
      amountUsd: '12.34',
      currency: 'USDT',
    });
    expect(gateway.parseWebhook(body, sign(body))).toEqual({
      gatewayPaymentId: 'INV-1',
      status: 'finished',
      priceAmountCents: 1234,
      payCurrency: 'usdt',
    });
  });

  it('accepts invoiceNo sent as a JSON number and normalises it to a string', () => {
    // The gateway's outbound webhook sends its raw Prisma int column value
    // (a JSON number) rather than the string invoiceNo its GraphQL API
    // returns — this was silently rejected as "missing invoiceNo" until
    // this normalisation was added.
    const body = JSON.stringify({
      invoiceNo: 318,
      status: 'paid',
      amountUsd: '25',
      currency: 'USD',
    });
    expect(gateway.parseWebhook(body, sign(body))).toEqual({
      gatewayPaymentId: '318',
      status: 'finished',
      priceAmountCents: 2500,
      payCurrency: 'usd',
    });
  });

  it('parses netAmountUsd into netAmountCents when the gateway reports one (its own commission deducted)', () => {
    const body = JSON.stringify({
      invoiceNo: 'INV-3',
      status: 'paid',
      amountUsd: '10.00',
      netAmountUsd: '9.50',
    });
    expect(gateway.parseWebhook(body, sign(body)).netAmountCents).toBe(950);
  });

  it('leaves netAmountCents undefined when the gateway payload has no netAmountUsd field', () => {
    const body = JSON.stringify({
      invoiceNo: 'INV-4',
      status: 'paid',
      amountUsd: '10.00',
    });
    expect(
      gateway.parseWebhook(body, sign(body)).netAmountCents,
    ).toBeUndefined();
  });

  it('maps an unknown gateway status to waiting rather than throwing', () => {
    const body = JSON.stringify({
      invoiceNo: 'INV-2',
      status: 'brand_new_status',
      amountUsd: 5,
    });
    expect(gateway.parseWebhook(body, sign(body)).status).toBe('waiting');
  });
});
