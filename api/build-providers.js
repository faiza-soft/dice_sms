// Generates api/odosms-providers.postman_collection.json from the official
// docs below. Run:  node api/build-providers.js
// Credentials are NEVER written here or in the output — every secret is an
// empty collection variable the user fills in inside Postman.
const fs = require('fs');
const path = require('path');

const q = (obj) => Object.entries(obj).map(([key, value]) => {
  const disabled = typeof value === 'string' && value.startsWith('!');
  return { key, value: disabled ? value.slice(1) : String(value), ...(disabled ? { disabled: true } : {}) };
});

function req({ name, method = 'GET', base, path: p = '', query = {}, body, headers = [], desc, examples = [] }) {
  const qs = Object.entries(query).filter(([, v]) => !(typeof v === 'string' && v.startsWith('!'))).map(([k, v]) => `${k}=${v}`).join('&');
  const raw = `${base}${p}${qs ? '?' + qs : ''}`;
  const item = {
    name,
    request: {
      method,
      header: headers,
      // Plain string URL: Postman rebuilds object-form URLs from host/path on
      // import and drops the path segment, so keep the full URL as written.
      url: raw,
      description: desc,
    },
    response: examples.map((e) => ({
      name: e.name,
      status: e.status || 'OK',
      code: e.code || 200,
      _postman_previewlanguage: 'json',
      header: [{ key: 'Content-Type', value: 'application/json' }],
      body: typeof e.body === 'string' ? e.body : JSON.stringify(e.body, null, 2),
    })),
  };
  if (body !== undefined) {
    // Drop optional fields marked with a leading '!' (same convention as query params).
    const clean = typeof body === 'string' ? body : Object.fromEntries(Object.entries(body).filter(([, v]) => !(typeof v === 'string' && v.startsWith('!'))));
    item.request.body = { mode: 'raw', raw: typeof clean === 'string' ? clean : JSON.stringify(clean, null, 2), options: { raw: { language: 'json' } } };
    item.request.header = [...headers, { key: 'Content-Type', value: 'application/json' }];
  }
  return item;
}

const folder = (name, description, item) => ({ name, description, item });

// ---------------------------------------------------------------- DURIAN RCS
const DUR_BASE = '{{durian_base}}'; // official: https://api.durianrcs.com/oss/get_api
const DUR_AUTH = { name: '{{durian_name}}', ApiKey: '{{durian_api_key}}' };
const durian = folder(
  'Durian RCS',
  'Official doc: Durian RCS "Interface document version: v2.0". Base: https://api.durianrcs.com/oss/get_api/<command>. Auth: name + ApiKey query params on every call. Response: { code, msg, data }. Always check code (not HTTP status). Fill durian_name / durian_api_key in Variables.',
  [
    req({ name: 'getUserInfo — account details', base: DUR_BASE, path: '/getUserInfo', query: { ...DUR_AUTH }, desc: 'Account username, score (balance), creation date. Cheap "is my key valid?" check. Our adapter reads data.score.', examples: [
      { name: 'Success', body: { code: 200, msg: 'Success', data: { username: 'admin', score: 100, create_date: '2020-09-09 12:16:59' } } },
      { name: 'Error (bad key)', body: { code: 401, msg: 'Incorrect username or ApiKey', data: '' } },
    ] }),
    req({ name: 'getMobile 2.1 — reserve one number (single)', base: DUR_BASE, path: '/getMobile', query: { ...DUR_AUTH, cuy: 'us', pid: '{{pid}}', isblack: 0, serial: 2, secret_key: 'null', 'pse': '!', num: '!', qty: '!' }, desc: 'REAL rental — reserves a number and spends balance. Returns the number only. serial must match the later getMsg call. Error codes: 400 account not found, 401 bad key, 403 wrong country, 405 no numbers, 407 insufficient balance, 408 24h limit reached, 409 too frequent, 4000031 parameter not open, 4000032 secret_key error, 4000033 serial error.', examples: [
      { name: 'Success (single)', body: { code: 200, msg: 'Success', data: '8801700000000' } },
      { name: 'Error (insufficient balance)', body: { code: 407, msg: 'Insufficient credits balance, please recharge to continue', data: '' } },
    ] }),
    req({ name: 'getMobile 2.1 — reserve multiple numbers (serial=1)', base: DUR_BASE, path: '/getMobile', query: { ...DUR_AUTH, cuy: 'us', pid: '{{pid}}', isblack: 0, serial: 1, num: 2, secret_key: 'null' }, desc: 'REAL rental — num = 1-10 numbers in one call. serial=1 returns an array.', examples: [
      { name: 'Success (multiple)', body: { code: 200, msg: 'Success', data: ['8801700000000', '8801700000001'] } },
    ] }),
    req({ name: 'getMobile 2.2 — number + country code', base: DUR_BASE, path: '/getMobile', query: { ...DUR_AUTH, cuy: 'us', pid: '{{pid}}', isblack: 0, serial: 2, secret_key: 'null', multiple: 1 }, desc: 'REAL rental. Same endpoint as 2.1, plus multiple=1: data is "<number>#<country code>". Use either 2.1 or 2.2 per number, not both.', examples: [
      { name: 'Success (single, with country code)', body: { code: 200, msg: 'Success', data: '+5517384170#84' } },
    ] }),
    req({ name: 'getMsg — fetch verification code', base: DUR_BASE, path: '/getMsg', query: { ...DUR_AUTH, pid: '{{pid}}', pn: '{{pn}}', serial: 2 }, desc: 'Poll every 15 seconds after getMobile. code 404 = not ready, keep polling. code 200 = code in data. 405 = failed to receive (terminal). serial must equal the one used on getMobile.', examples: [
      { name: 'Success (code received)', body: { code: 200, msg: 'Success', data: '123456' } },
      { name: 'Error (not ready yet)', body: { code: 404, msg: 'SMS not ready, try again later', data: '' } },
    ] }),
    req({ name: 'getStatus — is number occupied / SMS received', base: DUR_BASE, path: '/getStatus', query: { ...DUR_AUTH, pid: '{{pid}}', pn: '{{pn}}', serial: 2 }, desc: 'Lighter check than getMsg. code 100 = occupied, SMS not yet; 200 = occupied, SMS received; 101 = not occupied, no SMS; 400 blocked; 401 bad key; 403 invalid pid; 404 invalid number.', examples: [
      { name: 'Not occupied, no SMS', body: { code: 101, msg: 'The number is not occupied and no SMS is received', data: '' } },
      { name: 'Occupied, SMS received', body: { code: 200, msg: 'SMS received', data: '' } },
    ] }),
    req({ name: 'passMobile — release number', base: DUR_BASE, path: '/passMobile', query: { ...DUR_AUTH, pid: '{{pid}}', pn: '{{pn}}', serial: 2 }, desc: 'Gives a reserved number back early. Same call our adapter cancel() makes. Errors: 400 blocked, 401 bad key, 402 empty key, 405 failed, 406 invalid number.', examples: [
      { name: 'Success', body: { code: 200, msg: 'Success', data: '' } },
    ] }),
    req({ name: 'addBlack — blacklist a number', base: DUR_BASE, path: '/addBlack', query: { ...DUR_AUTH, pid: '{{pid}}', pn: '{{pn}}' }, desc: 'Permanently blacklist a number so getMobile (isblack=1) never offers it again. Doc advises only blacklisting after several failed attempts. Errors: 4000031 already blacklisted, 405 invalid number.', examples: [
      { name: 'Success', body: { code: 200, msg: 'Success', data: '' } },
      { name: 'Error (already blacklisted)', body: { code: 4000031, msg: 'Do not repeat', data: '' } },
    ] }),
    req({ name: 'getBlack — is number blacklisted', base: DUR_BASE, path: '/getBlack', query: { ...DUR_AUTH, pid: '{{pid}}', pn: '{{pn}}', serial: 2 }, desc: 'Check whether a number is on your blacklist.', examples: [
      { name: 'On the blacklist', body: { code: 200000, msg: 'Blacklist added successfully', data: '' } },
      { name: 'Not on the blacklist', body: { code: 4000031, msg: 'The number is not added to the blacklist', data: '' } },
    ] }),
    req({ name: 'getCountryNumber — country distribution of online numbers', base: DUR_BASE, path: '/getCountryNumber', query: { ...DUR_AUTH, pid: '{{pid}}', sy: '!' }, desc: 'Official stock endpoint: count of currently available numbers per country (cuy), for one project id.', examples: [
      { name: 'Success', body: { code: 200, msg: 'Success', data: [{ count: 1500, cuy: '1' }, { count: 320, cuy: '84' }] } },
    ] }),
    req({ name: 'getCountryPhoneNum — (used by our adapter, /out/ext_api)', base: '{{durian_adapter_base}}', path: '/getCountryPhoneNum', query: { ...DUR_AUTH, pid: '{{pid}}', vip: 'null' }, desc: 'NOT in the official doc above. This is the endpoint our DurianRcsAdapter actually calls for stock, on https://api.durianrcs.com/out/ext_api. Returns an object keyed by country code: {"us": 144, "th": 311, ...}. Only US is kept by our code.', examples: [
      { name: 'Success', body: { code: 200, msg: 'Success', data: { us: 144, th: 311 } } },
    ] }),
  ],
);

// ---------------------------------------------------------------- TELLABOT
const TB_BASE = '{{tb_base}}'; // https://www.tellabot.com/api_command.php
const TB_AUTH = { user: '{{tb_user}}', api_key: '{{tb_api_key}}' };
const tellabot = folder(
  'Tellabot',
  'Official reference: https://www.tellabot.com/api_command_reference.php. Base: https://www.tellabot.com/api_command.php, HTTP GET for every command, selected with cmd=... . Auth: user + api_key. Webhook (POST form-encoded) events: incoming_message (id, timestamp, date_time, from, to, service, reply, pin, price) and priority_request (status, id, mdn, service, price). Fill tb_user / tb_api_key in Variables.',
  [
    req({ name: 'request — rent an MDN (REAL, charges)', base: TB_BASE, query: { ...TB_AUTH, cmd: 'request', service: '{{tb_service}}', mdn: '!', areacode: '!', state: '!', markup: '!' }, desc: 'REAL rental. service = up to 5 comma-separated names. Optional: mdn (reuse specific number), areacode (3-digit), state (2-letter), markup (10-2000 bid for priority). Copy message[0].id into tb_id.', examples: [
      { name: 'Success', body: { status: 'ok', message: [{ id: '10000001', mdn: '15302286946', service: 'Amazon', status: 'Reserved', state: '', markup: 0, price: 0.5, carrier: 'TMobile', till_expiration: 900 }] } },
      { name: 'Error (no numbers)', body: { status: 'error', message: 'No numbers available, retry later' } },
    ] }),
    req({ name: 'request_status — poll a request', base: TB_BASE, query: { ...TB_AUTH, cmd: 'request_status', id: '{{tb_id}}' }, desc: 'Status of a request. Adapter treats status "Completed" as ready and then calls read_sms.', examples: [
      { name: 'Success', body: { status: 'ok', message: [{ id: '10000001', mdn: '12345678901', service: 'Amazon', status: 'Reserved', state: 'CA', markup: 20, carrier: 'ATT', till_expiration: 890 }] } },
      { name: 'Error', body: { status: 'error', message: 'Invalid request ID' } },
    ] }),
    req({ name: 'reject — reject / release an MDN', base: TB_BASE, query: { ...TB_AUTH, cmd: 'reject', id: '{{tb_id}}' }, desc: 'Releases a request. Same call our adapter cancel() makes.', examples: [
      { name: 'Success', body: { status: 'ok', message: 'MDN has been rejected' } },
      { name: 'Error', body: { status: 'error', message: 'Invalid request ID' } },
    ] }),
    req({ name: 'read_sms — read received messages', base: TB_BASE, query: { ...TB_AUTH, cmd: 'read_sms', id: '{{tb_id}}', mdn: '!', service: '!' }, desc: 'Messages, optionally filtered by id, mdn, or service. Adapter reads pin (code) and reply (full text).', examples: [
      { name: 'Success', body: { status: 'ok', message: [{ timestamp: '1600108956', date_time: '2020-09-14 14:42:36 EDT', from: '22000', to: '18503814729', service: 'Google', price: 1.2, reply: 'G-804036 is your Google verification code.', pin: 'G-804036' }] } },
      { name: 'Error (no messages)', body: { status: 'error', message: 'No messages' } },
    ] }),
    req({ name: 'list_services — catalogue with prices and stock', base: TB_BASE, query: { ...TB_AUTH, cmd: 'list_services', service: '!' }, desc: 'All services (or comma-separated subset). Fields: name, price, ltr_price, ltr_short_price, otp_available, ltr_available, recommended_markup. Our adapter reads this as the catalogue.', examples: [
      { name: 'Success', body: { status: 'ok', message: [{ name: 'Google', price: '1.00', ltr_price: '20.00', ltr_short_price: '5.00', otp_available: '74', ltr_available: '3', recommended_markup: '10' }] } },
      { name: 'Error', body: { status: 'error', message: 'Invalid service name DummyService' } },
    ] }),
    req({ name: 'balance — account balance', base: TB_BASE, query: { ...TB_AUTH, cmd: 'balance' }, desc: 'Account balance. Adapter reads message as a decimal dollar amount.', examples: [
      { name: 'Success', body: { status: 'ok', message: '10.00' } },
    ] }),
  ],
);

// ---------------------------------------------------------------- GETATEXT
const GA_BASE = '{{ga_base}}'; // https://getatext.com/api/v1
const GA_LEGACY = '{{ga_legacy_base}}'; // https://getatext.com/stubs
const GA_AUTH_H = [{ key: 'Auth', value: '{{ga_api_key}}' }];
const ga = (name, method, p, opts = {}) => req({ name, method, base: GA_BASE, path: p, headers: GA_AUTH_H, ...opts });
const legacy = (name, action, params = {}, desc, examples = []) => req({ name: `${action} — ${name}`, base: GA_LEGACY, path: '/handler_api.php', query: { api_key: '{{ga_api_key}}', action, ...params }, desc, examples });

const getatext = folder(
  'Getatext',
  'Official docs: https://getatext.com/api-docs. Modern API base https://getatext.com/api/v1 — every call sends header "Auth: <key>". Legacy SMS-Activate-style stub https://getatext.com/stubs/handler_api.php — api_key query param, action=... Rate limits noted per request. Fill ga_api_key in Variables.',
  [
    folder('Modern API — rentals', 'Rent and manage short-term rentals.', [
      ga('rent-a-number', 'POST', '/rent-a-number', { body: { service: '{{ga_service}}', max_price: '!', carrier: '!', keep_carrier: '!', lock_area_code: '!', area_codes: '!' }, desc: 'REAL rental (2 req/sec). service required. Optional: max_price, carrier, keep_carrier, lock_area_code, area_codes. Carrier/area-code surcharges: +20% each, +40% combined.', examples: [
        { name: 'Success (201)', code: 201, body: { id: 12345, status: 'success', message: 'Number rented successfully.', number: '1234567890', service_name: 'Whatsapp', price: '0.55', new_balance: '113.32', end_time: '2025-07-06 15:43:37' } },
        { name: 'Error (out of stock)', code: 400, body: { status: 'error', message: 'Out of stock' } },
      ] }),
      ga('rent-specific-number', 'POST', '/rent-specific-number', { body: { number: '{{ga_number_exact}}', service: '{{ga_service}}', max_price: '!' }, desc: 'REAL rental of an exact number. Flat +20% surcharge; returning customers get 50% base discount before surcharge. No carrier/area-code parameters.', examples: [
        { name: 'Success (201)', code: 201, body: { id: 12345, status: 'success', message: 'Number rented successfully.', number: '1234567890', service_name: 'Whatsapp', price: 0.66, new_balance: 113.32, country: 'usa', returning_customer: false, end_time: '2025-07-06 15:43:37' } },
      ] }),
      ga('rent-multiple-services', 'POST', '/rent-multiple-services', { body: { services: '{{ga_service}},telegram', max_price: '!', carrier: '!', keep_carrier: '!', rent_area_codes: '!', lock_area_code: '!' }, desc: 'REAL rental — several services on the same number (1 req/sec). All services must be available on the same number.', examples: [
        { name: 'Success (201)', code: 201, body: { status: 'success', rentals: [{ id: 12345, status: 'success', number: '1234567890', service_name: 'Whatsapp', price: '0.55', end_time: '2025-07-06 15:43:37' }], new_balance: '111.82', total_cost: '1.50' } },
      ] }),
      ga('cancel-rental', 'POST', '/cancel-rental', { body: { id: '{{ga_id}}' }, desc: 'Cancel a rental and reclaim unused time (1 req/sec). 5-minute lock before cancel is allowed unless disabled.', examples: [
        { name: 'Success (200)', body: { id: 12345, status: 'cancelled', number: '1234567890', service_name: 'Whatsapp', cost: '0.55', balance: '113.87', end_time: '2025-07-06 15:43:37' } },
      ] }),
      ga('rental-status', 'POST', '/rental-status', { body: { id: '{{ga_id}}' }, desc: 'Status of a rental (1 req/sec). Adapter: a non-empty code = received; status cancelled/completed = gone; otherwise waiting.', examples: [
        { name: 'Success (200)', body: { id: 12345, status: 'active', number: '1234567890', service_name: 'Whatsapp', cost: '0.55', balance: '113.32', end_time: '2025-07-06 15:43:37' } },
      ] }),
      ga('rental-status completed (mark done)', 'POST', '/rental-status/{{ga_id}}/completed', { desc: 'Mark a rental as completed once you have the code.', examples: [
        { name: 'Success (200)', body: { status: 'success', message: 'Rental marked as completed successfully.', rental: { id: 12345, number: '1234567890', service_name: 'Whatsapp', price: '0.1', new_balance: '9.9', end_time: '2025-08-12 00:19:30' } } },
      ] }),
      ga('re-rent', 'POST', '/re-rent', { body: { rental_id: '{{ga_id}}' }, desc: 'Rent again on the same number from a previous rental.', examples: [
        { name: 'Success (201)', code: 201, body: { id: 12345, status: 'success', message: 'Number rented successfully.', number: '1234567890', service_name: 'Whatsapp', price: '0.55', new_balance: '113.32', end_time: '2025-07-06 15:43:37' } },
      ] }),
    ]),
    folder('Modern API — prices & stock', 'Catalogue, stock, and balance.', [
      ga('prices-info', 'GET', '/prices-info', { desc: 'Price and stock for one service (the doc shows one service per call).', examples: [
        { name: 'Success (200)', body: { service_name: 'Whatsapp', api_name: 'whatsapp', multiple_sms: 'true', price: '0.55', ttl: 5, stock: 66, cashback: false } },
      ] }),
      ga('prices-info-stock', 'POST', '/prices-info-stock', { body: { service: '{{ga_service}}' }, desc: 'Stock per country code for a service. Error 503 = stock calculation pending.', examples: [
        { name: 'Success (200)', body: { status: 'success', service: 'whatsapp', stock: { '555': 9, '852': 3 } } },
        { name: 'Error (422)', code: 422, body: { status: 'error', message: 'Missing service parameter' } },
      ] }),
      ga('balance', 'GET', '/balance', { desc: 'Account balance.', examples: [
        { name: 'Success (200)', body: { status: 'success', balance: '10.55' } },
      ] }),
    ]),
    folder('Modern API — long rentals (per number)', 'Long-term number rentals.', [
      ga('long-rentals/prices', 'GET', '/long-rentals/prices', { desc: 'Long-rental prices by period (1w, 2w, 1m) and stock.', examples: [
        { name: 'Success (200)', body: { status: 'success', prices: { '1w': 10.99, '2w': 12.99, '1m': 14.99 }, stock: 42 } },
      ] }),
      ga('long-rentals (list)', 'GET', '/long-rentals', { desc: 'Your long rentals.', examples: [
        { name: 'Success (200)', body: { status: 'success', long_rentals: [{ id: 1, number: '1234567890', end_time: '2025-07-06', rented_at: '2025-07-01', price: '10.55', status: 'Active', period: '1 Week', auto_renew: true }] } },
      ] }),
      ga('long-rentals (create)', 'POST', '/long-rentals', { body: { rental_time: '1w', auto_renew: '!', area_codes: '!' }, desc: 'REAL. rental_time = 1w, 2w, 1m, or 1y. area_codes adds 20%.', examples: [
        { name: 'Success (200)', body: { status: 'success', long_rental: { id: 1, number: '1234567890', end_time: '2025-07-06', rented_at: '2025-07-01', price: '10.55', status: 'Active', period: '1 Week', auto_renew: true } } },
      ] }),
      ga('long-rentals/{id}/update', 'POST', '/long-rentals/{{ga_id}}/update', { body: { action: 'renew', auto_renew: '!' }, desc: 'action = renew, cancel, or auto_renew (auto_renew also takes the auto_renew boolean).', examples: [
        { name: 'Success (200)', body: { status: 'success', long_rental: { id: 1, number: '1234567890', status: 'Active' } } },
      ] }),
      ga('long-rentals/{id}/messages', 'GET', '/long-rentals/{{ga_id}}/messages', { desc: 'Messages received on a long rental.', examples: [
        { name: 'Success (200)', body: { status: 'success', messages: [{ message: 'Example message', number: '1234567890', rented_at: '2025-07-28T12:39:32-04:00', sender: '8888' }] } },
      ] }),
      ga('long-rentals/retakeable', 'GET', '/long-rentals/retakeable', { desc: 'Expired long rentals you can retake, with fee.', examples: [
        { name: 'Success (200)', body: { status: 'success', retake_fee: 0.3, long_rentals: [{ id: 1, number: '1234567890', period: '1 Week', expired_at: '2026-08-28', fee: 0.3, periods: [{ value: '1w', label: '1 Week', cost: 10.99, fee: 0.3, total: 11.29 }] }] } },
      ] }),
      ga('long-rentals/{id}/retake', 'POST', '/long-rentals/{{ga_id}}/retake', { body: { rental_time: '1w', auto_renew: '!' }, desc: 'Retake an expired long rental. 404 not found, 422 not expired / unavailable.', examples: [
        { name: 'Success (201)', code: 201, body: { status: 'success', message: 'Long rental retaken successfully.', long_rental: { id: 42, number: '1234567890', end_time: '2026-09-09', rented_at: '2026-09-02', price: '10.99', status: 'Active', period: '1 Week', auto_renew: true, retake_of_id: 1, retake_fee: '0.30' } } },
      ] }),
    ]),
    folder('Modern API — service long rentals (per service)', 'Long rentals scoped to one service.', [
      ga('service-long-rentals/prices', 'GET', '/service-long-rentals/prices', { desc: 'Per-service long-rental prices.', examples: [
        { name: 'Success (200)', body: { status: 'success', service_long_rental_prices: [{ service_name: 'Whatsapp', api_name: 'whatsapp', prices: [{ period: '1d', cost: '1.50' }] }] } },
      ] }),
      ga('service-long-rentals (list)', 'GET', '/service-long-rentals', { desc: 'Your service long rentals.', examples: [
        { name: 'Success (200)', body: { status: 'success', service_long_rentals: [{ id: 1, number: '1234567890', service_name: 'Whatsapp', api_name: 'whatsapp', end_time: '2026-04-26', rented_at: '2026-04-19', cost: '5.00', status: 'Active', period: '7 Days', auto_renew: true }] } },
      ] }),
      ga('service-long-rentals (create)', 'POST', '/service-long-rentals', { body: { service: '{{ga_service}}', period: '7d', auto_renew: '!', area_codes: '!', lock_area_code: '!' }, desc: 'REAL. period = 1d, 3d, 7d, 14d, 30d (service must be configured for it). 403 not enabled, 422 invalid period.', examples: [
        { name: 'Success (201)', code: 201, body: { status: 'success', message: 'Service long rental created successfully.', service_long_rental: { id: 1, number: '1234567890', service_name: 'Whatsapp', api_name: 'whatsapp', end_time: '2026-04-26', rented_at: '2026-04-19', cost: '5.00', status: 'Active', period: '7 Days', auto_renew: true } } },
      ] }),
      ga('service-long-rentals/{number}/cancel', 'POST', '/service-long-rentals/{{ga_number}}/cancel', { body: { service: '!' }, desc: 'Cancel. 422 if messages received or window expired. service needed if several services share the number.', examples: [
        { name: 'Success (200)', body: { status: 'success', message: 'Service long rental cancelled successfully.', service_long_rental: { id: 1, number: '1234567890', service_name: 'Whatsapp', status: 'Cancelled', period: '7 Days', auto_renew: true } } },
      ] }),
      ga('service-long-rentals/{number}/auto-renew', 'POST', '/service-long-rentals/{{ga_number}}/auto-renew', { body: { auto_renew: true, service: '!' }, desc: 'Turn auto-renew on or off.', examples: [
        { name: 'Success (200)', body: { status: 'success', service_long_rental: { id: 1, number: '1234567890', auto_renew: true } } },
      ] }),
      ga('service-long-rentals/{number}/renew', 'POST', '/service-long-rentals/{{ga_number}}/renew', { body: { service: '!' }, desc: 'Renew now.', examples: [
        { name: 'Success (200)', body: { status: 'success', message: 'Service long rental renewed successfully.', service_long_rental: { id: 1, number: '1234567890', end_time: '2026-05-03', status: 'Active' } } },
      ] }),
      ga('service-long-rentals/{number}/messages', 'GET', '/service-long-rentals/{{ga_number}}/messages', { query: { service: '!' }, desc: 'Messages on a service long rental.', examples: [
        { name: 'Success (200)', body: { status: 'success', messages: [{ message: 'Your Whatsapp code is 123456', sender: '8888', received_at: '2026-04-19T12:39:32-04:00', number: '1234567890', service_name: 'Whatsapp' }] } },
      ] }),
      ga('service-long-rentals/retakeable', 'GET', '/service-long-rentals/retakeable', { desc: 'Expired service long rentals you can retake.', examples: [
        { name: 'Success (200)', body: { status: 'success', retake_fee: 0.3, service_long_rentals: [{ id: 7, number: '1234567890', service_name: 'Whatsapp', period: '7 Days', expired_at: '2026-08-28', fee: 0.3, periods: [{ value: '7d', label: '7 Days', cost: 5, fee: 0.3, total: 5.3 }] }] } },
      ] }),
      ga('service-long-rentals/{number}/retake', 'POST', '/service-long-rentals/{{ga_number}}/retake', { body: { period: '7d', service: '!', auto_renew: '!' }, desc: 'Retake an expired service long rental.', examples: [
        { name: 'Success (201)', code: 201, body: { status: 'success', message: 'Service long rental retaken successfully.', service_long_rental: { id: 88, number: '1234567890', service_name: 'Whatsapp', end_time: '2026-09-09', status: 'Active', retake_of_id: 7, retake_fee: '0.30' } } },
      ] }),
    ]),
    folder('Modern API — auctions', 'Number auctions.', [
      ga('auctions (list)', 'GET', '/auctions', { desc: 'Active auctions.', examples: [
        { name: 'Success (200)', body: { status: 'success', auctions: [{ id: 1, service_name: 'Whatsapp', current_bid: '0.55', end_time: '2026-02-02 18:30:00', amount: 100 }] } },
      ] }),
      ga('auctions/{id}/bid', 'POST', '/auctions/{{ga_id}}/bid', { body: { bid_amount: 0.6 }, desc: 'Bid. Must exceed current bid.', examples: [
        { name: 'Success (200)', body: { status: 'success', message: 'Bid placed successfully.', new_current_bid: '0.60' } },
      ] }),
    ]),
    folder('Records (code by URL)', 'Record endpoint — requires account enablement.', [
      req({ name: 'record — read code by token', base: 'https://getatext.com/api', path: '/record', query: { token: '{{ga_record_token}}' }, desc: 'Returns the code for a record token. Requires "Code By URL" enabled on the account (returned as record_url / record_pair in rental responses).', examples: [
        { name: 'Code received', body: { code: 1, msg: 'success', data: { code: '123456', code_time: '2026-08-25 14:03:11', expired_date: '2026-09-09 00:00:00' } } },
        { name: 'No code yet', body: { code: 0, msg: 'No verification code', data: { code: '', code_time: '', expired_date: '2026-09-09 00:00:00' } } },
      ] }),
    ]),
    folder('Legacy stub — handler_api.php (SMS-Activate style)', 'action= selects the call. Rate limit: 20 req/sec per key. Responses are plain text unless noted.', [
      legacy('getNumber', 'getNumber', { service: '{{ga_service}}', country: 'usa', operator: '!', forward: '!', maxPrice: '!', carrier: '!', keep_carrier: '!', area_codes: '!', lock_area_code: '!', max_price: '!' }, 'REAL rental. Text response.', [
        { name: 'Success (text)', body: 'ACCESS_NUMBER:12345:11234567890' },
        { name: 'Error (text)', body: 'NO_NUMBERS' },
      ]),
      legacy('getNumberV2', 'getNumberV2', { service: '{{ga_service}}', country: 'usa' }, 'REAL rental. Same as getNumber, but JSON.', [
        { name: 'Success (JSON)', body: { activationId: '12345', phoneNumber: '11234567890', activationCost: '0.55', countryCode: '187', canGetAnotherSms: true, activationTime: '2026-08-22 15:43:37', activationOperator: 'tmobile' } },
      ]),
      legacy('getStatus', 'getStatus', { id: '{{ga_id}}' }, 'Poll for code. Text response.', [
        { name: 'Code received', body: 'STATUS_OK:654321' },
        { name: 'Waiting', body: 'STATUS_WAIT_CODE' },
        { name: 'Cancelled', body: 'STATUS_CANCEL' },
      ]),
      legacy('getFullSms', 'getFullSms', { id: '{{ga_id}}' }, 'Full SMS text.', [
        { name: 'Success (text)', body: 'FULL_SMS:Your Whatsapp code is 654321' },
      ]),
      legacy('setStatus', 'setStatus', { id: '{{ga_id}}', status: '8' }, 'status: 1 ready, 3 retry, 6 complete, 8 or -1 cancel.', [
        { name: 'Cancel (8)', body: 'ACCESS_CANCEL' },
      ]),
      legacy('getBalance', 'getBalance', {}, 'Balance. Text response.', [
        { name: 'Success (text)', body: 'ACCESS_BALANCE:100.50' },
      ]),
      legacy('getBalanceAndCashBack', 'getBalanceAndCashBack', {}, 'Balance and cashback. Text response.', [
        { name: 'Success (text)', body: 'ACCESS_BALANCE:100.50:0.00' },
      ]),
      legacy('getExtraActivation', 'getExtraActivation', { id: '{{ga_id}}' }, 'Another number on the same original rental.', [
        { name: 'Success (text)', body: 'ACCESS_NUMBER:12346:11234567890' },
      ]),
      legacy('getPrices', 'getPrices', { country: 'usa' }, 'Prices and stock (JSON). Our adapter uses this as the catalogue source.', [
        { name: 'Success (JSON)', body: { usa: { whatsapp: { cost: 0.55, count: 1200, any: { cost: 0.55, count: 1200 } } } } },
      ]),
      legacy('getNumbersStatus', 'getNumbersStatus', {}, 'Stock per service_country key (JSON).', [
        { name: 'Success (JSON)', body: { whatsapp_0: '1200', telegram_0: '980' } },
      ]),
      legacy('getCountries', 'getCountries', {}, 'Country list (JSON).', [
        { name: 'Success (JSON)', body: { '187': { id: 187, rus: 'США', eng: 'USA', chn: '美国', visible: 1, retry: 1, rent: 0, multiService: 0 } } },
      ]),
      legacy('getOperators', 'getOperators', { country: 'usa' }, 'Operators per country (JSON).', [
        { name: 'Success (JSON)', body: { countryOperators: { '187': ['any', 'at&t', 'tmobile'] } } },
      ]),
      legacy('getActiveActivations', 'getActiveActivations', {}, 'Your active rentals (JSON).', [
        { name: 'Success (JSON)', body: { status: 'success', activeActivations: [{ activationId: '12345', serviceCode: 'whatsapp', phoneNumber: '11234567890', activationCost: '0.55', activationStatus: '1', smsCode: '', activationTime: '2026-08-22 15:43:37', countryCode: '187', countryName: 'usa', canGetAnotherSms: '0' }] } },
        { name: 'Error (JSON)', body: { status: 'error', error: 'NO_ACTIVATIONS' } },
      ]),
      legacy('getTopCountriesByService', 'getTopCountriesByService', { service: '{{ga_service}}' }, 'Top countries for a service (JSON).', [
        { name: 'Success (JSON)', body: { '0': { country: 187, count: 1200, price: 0.55, retail_price: 0.55 } } },
      ]),
    ]),
  ],
);

const collection = {
  info: {
    name: 'odoSMS — Provider APIs',
    description: 'One collection, one folder per provider, built from each provider\'s official documentation. Import into Postman, then fill the credential variables (Variables tab) yourself. Credentials are never stored in this file. Cost-incurring endpoints (rent, long rent, bid, retake) are marked REAL in their descriptions — do not run them casually.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'durian_base', value: 'https://api.durianrcs.com/oss/get_api' },
    { key: 'durian_adapter_base', value: 'https://api.durianrcs.com/out/ext_api' },
    { key: 'durian_name', value: '' },
    { key: 'durian_api_key', value: '' },
    { key: 'pid', value: '', description: 'Durian project id for one service (e.g. WhatsApp = 107).' },
    { key: 'pn', value: '', description: 'Phone number from a Durian getMobile response.' },
    { key: 'tb_base', value: 'https://www.tellabot.com/api_command.php' },
    { key: 'tb_user', value: '' },
    { key: 'tb_api_key', value: '' },
    { key: 'tb_service', value: '', description: 'Tell A Bot service name, e.g. whatsapp.' },
    { key: 'tb_id', value: '', description: 'Request id returned by Tell A Bot request.' },
    { key: 'ga_base', value: 'https://getatext.com/api/v1' },
    { key: 'ga_legacy_base', value: 'https://getatext.com/stubs' },
    { key: 'ga_api_key', value: '' },
    { key: 'ga_service', value: '', description: 'Getatext service api_name, e.g. whatsapp.' },
    { key: 'ga_id', value: '', description: 'Rental / activation id.' },
    { key: 'ga_number', value: '', description: 'Phone number (for service long rentals).' },
    { key: 'ga_number_exact', value: '', description: 'Exact number for rent-specific-number.' },
    { key: 'ga_record_token', value: '' },
  ],
  item: [durian, tellabot, getatext],
};


// Reseller subset: only the endpoints the platform actually needs to rent,
// poll, release, check balance and read stock/catalogue.
const RESELLER = {
  'Durian RCS': ['getUserInfo — account details', 'getMobile 2.1 — reserve one number (single)', 'getMsg — fetch verification code', 'passMobile — release number', 'getCountryPhoneNum — (used by our adapter, /out/ext_api)'],
  'Tellabot': ['balance — account balance', 'request — rent an MDN (REAL, charges)', 'request_status — poll a request', 'read_sms — read received messages', 'reject — reject / release an MDN', 'list_services — catalogue with prices and stock'],
  'Getatext': ['balance', 'rent-a-number', 'rental-status', 'cancel-rental', 'prices-info-stock', 'getPrices — getPrices'],
};
// Full documentation for each reseller request (shown in Postman's Docs tab).
// Sources: Durian official interface doc v2.0; Tell A Bot api_command_reference;
// Getatext api-docs (https://getatext.com/api-docs).
const DOCS = {
  'getUserInfo — account details': `## getUserInfo — account balance
Method: GET · Base: Durian official API (https://api.durianrcs.com/oss/get_api)

| Param | Required | Meaning |
|---|---|---|
| name | yes | username |
| ApiKey | yes | API key |

Our adapter reads data.score as the balance.

**Success:** \`{"code":200,"msg":"Success","data":{"username":"admin","score":100,"create_date":"2020-09-09 12:16:59"}}\`

**Error codes:** 401 incorrect username or ApiKey · 402 empty username or ApiKey · 400 account blocked`,

  'getMobile 2.1 — reserve one number (single)': `## getMobile 2.1 — reserve one number
Method: GET · REAL rental: reserves a number and spends account balance.

| Param | Required | Meaning |
|---|---|---|
| name, ApiKey | yes | auth |
| cuy | yes | country code, us for USA |
| pid | yes | project id (service) |
| serial | yes | 1 = multiple, 2 = single. Must match getMsg for the same number |
| isblack | no | 1 = skip blacklisted numbers |
| secret_key | special projects only | leave null |
| pse | no | number prefix filter, 3–8 digits |
| num | no | 1–10 numbers in one call (serial=1 for multiple) |
| qty | VIP only | — |

**Success (single):** \`{"code":200,"msg":"Success","data":"8801700000000"}\`

**Error codes:** 400 account not found · 401 bad key · 402 empty key · 403 wrong country · 404 invalid country ID · 405 no numbers available · 406 system error · 407 insufficient balance · 408 24-hour limit reached · 409 request too frequent · 4000031 parameter not open · 4000032 secret_key error · 4000033 serial error · 4000034 series limit reached`,

  'getMsg — fetch verification code': `## getMsg — fetch the SMS code
Method: GET · Poll every 15 seconds after getMobile.

| Param | Required | Meaning |
|---|---|---|
| name, ApiKey | yes | auth |
| pid | yes | project id |
| pn | yes | the phone number from getMobile |
| serial | yes | must equal the serial used for getMobile |

**Success:** \`{"code":200,"msg":"Success","data":"123456"}\` (serial=1 returns an array)

**Codes:** 404 SMS not ready (keep polling) · 405 failed to receive SMS (terminal) · 406 refresh and retry · 400 blocked · 403 invalid pid · 4000031 invalid serial`,

  'passMobile — release number': `## passMobile — release a reserved number
Method: GET · Gives a number back early. Same call our adapter's cancel() makes.

| Param | Required | Meaning |
|---|---|---|
| name, ApiKey | yes | auth |
| pid | yes | project id |
| pn | yes | number(s) to release |
| serial | yes | 1 = multiple, 2 = single |

**Success:** \`{"code":200,"msg":"Success","data":""}\`

**Codes:** 400 blocked · 401 bad key · 402 empty key · 405 failed · 406 invalid number`,

  'getCountryPhoneNum — (used by our adapter, /out/ext_api)': `## getCountryPhoneNum — live stock by country (our adapter)
Method: GET · Base: https://api.durianrcs.com/out/ext_api

This endpoint is NOT in Durian's official document above, but our DurianRcsAdapter calls it. It returns stock per country for one project id.

| Param | Required | Meaning |
|---|---|---|
| name, ApiKey | yes | auth |
| pid | yes | project id |
| vip | yes | send the literal string null |

**Success:** \`{"code":200,"msg":"Success","data":{"us":144,"th":311}}\` — keyed by country code, zero-stock countries omitted. Our adapter keeps only us.`,

  'balance — account balance': `## balance — account balance
Method: GET · Base: https://www.tellabot.com/api_command.php

| Param | Required | Meaning |
|---|---|---|
| user | yes | username or email |
| api_key | yes | API key |
| cmd | yes | balance |

**Success:** \`{"status":"ok","message":"10.00"}\`

**Error:** \`{"status":"error", ...}\` on bad credentials.`,

  'request — rent an MDN (REAL, charges)': `## request — rent a number (REAL, charges)
Method: GET · Base: https://www.tellabot.com/api_command.php

| Param | Required | Meaning |
|---|---|---|
| user | yes | username or email |
| api_key | yes | API key |
| cmd | yes | request |
| service | yes | service name, up to 5 comma-separated |
| mdn | no | reuse a specific number |
| areacode | no | 3-digit US area code |
| state | no | 2-letter US state |
| markup | no | bid 10–2000 for priority requests |

**Success:** \`{"status":"ok","message":[{"id":"10000001","mdn":"15302286946","service":"Amazon","status":"Reserved","state":"","markup":0,"price":0.50,"carrier":"TMobile","till_expiration":900}]}\`

**Errors:** \`Invalid service name ...\` · \`No numbers available, retry later\` · \`The MDN is not available\``,

  'request_status — poll a request': `## request_status — check a request
Method: GET

| Param | Required | Meaning |
|---|---|---|
| user, api_key | yes | auth |
| cmd | yes | request_status |
| id | yes | request id from request |

**Success:** \`{"status":"ok","message":[{"id":"10000001","mdn":"12345678901","service":"Amazon","status":"Reserved","state":"CA","markup":20,"carrier":"ATT","till_expiration":890}]}\`

**Error:** \`{"status":"error","message":"Invalid request ID"}\`

Our adapter treats status "Completed" as ready, then calls read_sms.`,

  'reject — reject / release an MDN': `## reject — release an MDN
Method: GET

| Param | Required | Meaning |
|---|---|---|
| user, api_key | yes | auth |
| cmd | yes | reject |
| id | yes | request id to reject |

**Success:** \`{"status":"ok","message":"MDN has been rejected"}\`

**Error:** \`{"status":"error","message":"Invalid request ID"}\``,

  'read_sms — read received messages': `## read_sms — read incoming SMS
Method: GET

| Param | Required | Meaning |
|---|---|---|
| user, api_key | yes | auth |
| cmd | yes | read_sms |
| id | no | filter by request id |
| mdn | no | filter by number |
| service | no | filter by service name |

**Success:** \`{"status":"ok","message":[{"timestamp":"1600108956","date_time":"2020-09-14 14:42:36 EDT","from":"22000","to":"18503814729","service":"Google","price":1.20,"reply":"G-804036 is your Google verification code.","pin":"G-804036"}]}\`

Adapter uses \`pin\` (the code) and \`reply\` (full text).

**Error:** \`{"status":"error","message":"No messages"}\``,

  'list_services — catalogue with prices and stock': `## list_services — catalogue
Method: GET

| Param | Required | Meaning |
|---|---|---|
| user, api_key | yes | auth |
| cmd | yes | list_services |
| service | no | comma-separated names; omit for all services |

**Success:** \`{"status":"ok","message":[{"name":"Google","price":"1.00","ltr_price":"20.00","ltr_short_price":"5.00","otp_available":"74","ltr_available":"3","recommended_markup":"10"}]}\`

Fields: price = short-term price, ltr_price = long-term price, otp_available = short-term stock, ltr_available = long-term stock.

**Error:** \`{"status":"error","message":"Invalid service name DummyService"}\``,

  'rent-a-number': `## rent-a-number — rent a US number (REAL, charges)
Method: POST · https://getatext.com/api/v1/rent-a-number · Rate limit: 2 requests/second

Auth: header \`Auth: <api key>\`. Body (JSON):

| Field | Required | Meaning |
|---|---|---|
| service | yes | service api_name, e.g. whatsapp |
| max_price | no | max price you accept (number) |
| carrier | no | preferred carrier |
| keep_carrier | no | boolean, force carrier match |
| lock_area_code | no | boolean, strict area code match |
| area_codes | no | comma-separated area codes |

Carrier and area code surcharges: +20% each, +40% when combined.

**Success (201):** \`{"id":12345,"status":"success","message":"Number rented successfully.","number":"1234567890","service_name":"Whatsapp","price":"0.55","new_balance":"113.32","end_time":"2025-07-06 15:43:37"}\`

**Errors:** 503 maintenance · 403 missing or invalid auth · 400 missing service, wrong carrier, insufficient funds, price over max, out of stock · 404 service not found · 408 number already taken · 429 rate limit`,

  'cancel-rental': `## cancel-rental — cancel and reclaim unused time
Method: POST · https://getatext.com/api/v1/cancel-rental · Rate limit: 1/second

Auth header \`Auth\`. Body: \`{"id": <rental id>}\` (required).

A 5-minute lock applies before cancellation is allowed, unless the account has it disabled.

**Success (200):** \`{"id":12345,"status":"cancelled","number":"1234567890","service_name":"Whatsapp","cost":"0.55","balance":"113.87","end_time":"2025-07-06 15:43:37"}\``,

  'rental-status': `## rental-status — check a rental and get the code
Method: POST · https://getatext.com/api/v1/rental-status · Rate limit: 1/second

Auth header \`Auth\`. Body: \`{"id": <rental id>}\` (required).

- A non-empty \`code\` field = SMS received.
- \`status\` "cancelled" or "completed" = rental is over.
- \`status\` "active" with no code = still waiting.

**Success (200):** \`{"id":12345,"status":"active","number":"1234567890","service_name":"Whatsapp","cost":"0.55","balance":"113.32","end_time":"2025-07-06 15:43:37"}\``,

  'prices-info-stock': `## prices-info-stock — stock per country for one service
Method: POST · https://getatext.com/api/v1/prices-info-stock

Auth header \`Auth\`. Body: \`{"service": "<api_name>"}\` (required).

**Success (200):** \`{"status":"success","service":"whatsapp","stock":{"555":9,"852":3}}\` — keys are country codes, values are counts.

**Errors:** 422 missing service · 404 unknown service · 503 stock calculation pending`,

  'balance': `## balance — account balance (Getatext)
Method: GET · https://getatext.com/api/v1/balance

Auth header \`Auth\`. No body.

**Success (200):** \`{"status":"success","balance":"10.55"}\``,

  'getPrices — getPrices': `## getPrices — full catalogue with prices and stock (legacy stub)
Method: GET · https://getatext.com/stubs/handler_api.php · Rate limit: 20/second per key

| Param | Required | Meaning |
|---|---|---|
| api_key | yes | your API key |
| action | yes | getPrices |
| country | no | usa, us, "united states", or 187. We use usa |
| service | no | comma-separated api names. OMIT to get every service |

**Success (JSON):** nested by country, then service:
\`{"usa":{"whatsapp":{"cost":0.55,"count":1200,"any":{"cost":0.55,"count":1200}}}}\`
- cost = price per number in USD
- count = numbers in stock

Our adapter uses this as the full catalogue. Do NOT add a service param if you want all services.`,
};

const applyDocs = (items) => items.map((it) => (it.item
  ? { ...it, item: applyDocs(it.item) }
  : (DOCS[it.name] ? { ...it, request: { ...it.request, description: DOCS[it.name] } } : it)));

function pick(items, names) {
  return items.flatMap((it) => {
    if (it.item) {
      const kept = pick(it.item, names);
      return kept.length ? [{ ...it, item: kept }] : [];
    }
    return names.includes(it.name) ? [it] : [];
  });
}
const resellerCollection = {
  ...collection,
  info: { ...collection.info, name: 'odoSMS — Reseller Provider APIs', description: 'Reseller subset: only the endpoints needed to rent, poll, release, check balance and read stock. Fill credentials in Variables.' },
  item: [durian, tellabot, getatext].map((f) => ({ ...f, item: applyDocs(pick(f.item, RESELLER[f.name])) })),
};
const resellerOut = path.join(__dirname, 'odosms-reseller.postman_collection.json');
fs.writeFileSync(resellerOut, JSON.stringify(resellerCollection, null, 2), 'utf-8');
console.log('written:', resellerOut);

function count(items) { return items.reduce((n, it) => n + (it.item ? count(it.item) : 1), 0); }
console.log('Durian requests:', count(durian.item));
console.log('Tellabot requests:', count(tellabot.item));
console.log('Getatext requests:', count(getatext.item));
