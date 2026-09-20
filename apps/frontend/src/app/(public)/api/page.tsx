import Link from 'next/link';
import { ApiCodeBlock } from '@/components/marketing/ApiCodeBlock';
import { ApiSidebarNav } from '@/components/marketing/ApiSidebarNav';
import { ApiTryItOut } from '@/components/marketing/ApiTryItOut';
import { ApiKeySidebarCard } from '@/components/marketing/ApiKeySidebarCard';
import { GridIcon } from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

const NAV = [
  { id: 'general-info', label: 'General Info', tag: 'Overview' },
  { id: 'get-balance', label: 'Getting user balance', tag: 'GET' },
  { id: 'rent-a-number', label: 'Renting a number', tag: 'GET' },
  { id: 'get-the-code', label: 'Getting the code', tag: 'GET' },
  { id: 'cancel-a-rental', label: 'Cancelling a rental', tag: 'GET' },
  { id: 'get-prices', label: 'Getting a list of services', tag: 'GET' },
  { id: 'webhooks', label: 'Webhooks', tag: 'EVENT' },
  { id: 'full-rest-api', label: 'Full REST API', tag: 'DOCS' },
];

export default function ApiDocsPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
  const stubUrl = `${apiUrl}/stubs/handler_api.php`;

  return (
    <div className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <section className="relative isolate overflow-hidden px-6 pb-12 pt-16 text-center sm:pt-20">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center opacity-[0.07] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent)] dark:opacity-[0.12]"
          style={{ backgroundImage: `url(${SITE_IMAGES.network})` }}
        />
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-400">
          📄 HTTP API DOCUMENTATION
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">API</h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-500 dark:text-slate-400">
          A single HTTP endpoint to rent phone numbers, receive OTP codes, check pricing, and read your wallet
          balance — compatible with existing sms-activate/DaisySMS automation scripts.
        </p>
      </section>

      <section className="px-6 pb-24">
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[240px_1fr]">
          {/* ================= SIDEBAR ================= */}
          <div className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <GridIcon width={13} height={13} /> ENDPOINTS INDEX
                </div>
                <ApiSidebarNav items={NAV} />
              </div>

              <ApiKeySidebarCard />
            </div>
          </div>

          {/* ================= CONTENT ================= */}
          <div className="min-w-0 space-y-10">
            {/* ---- General Info ---- */}
            <div id="general-info" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">General Info</h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                The DiceSMS API is one endpoint, differentiated by an <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">action</code> query
                parameter — the same shape sms-activate and DaisySMS clients already expect, so existing automation
                works by changing only the base URL and key. Every response is a plain-text status keyword in the
                format shown under each endpoint below, except <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">getPrices</code>, which
                returns a JSON object body (still under a plain-text content type — parse it as JSON regardless).
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Requests are rate-limited per IP — build in a retry/backoff if you&apos;re polling <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">getStatus</code> in
                a tight loop instead of using a webhook.
              </p>

              <div className="mt-5 flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                <span className="mt-0.5 text-indigo-600 dark:text-indigo-400">ℹ️</span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">Base URL</p>
                  <p className="mt-1 break-all font-mono text-sm text-slate-700 dark:text-slate-300">{stubUrl}</p>
                </div>
              </div>

              <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-slate-100">Authentication</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Every request needs your private <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">api_key</code> as a query parameter.
                Don&apos;t share it — rotate it instantly from your Profile page if it ever leaks.
              </p>
              <div className="mt-4">
                <ApiCodeBlock
                  label="Authorization example"
                  lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=getBalance"`]}
                />
              </div>

              <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-slate-100">Common errors</h3>
              <div className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
                {[
                  { code: 'BAD_KEY', desc: 'Missing or invalid api_key (401).' },
                  { code: 'BANNED', desc: 'Account is banned (401).' },
                  { code: 'BAD_ACTION', desc: 'Unrecognized action value.' },
                  { code: 'BAD_SERVICE', desc: 'service code is missing or doesn’t match a real, active service.' },
                  { code: 'BAD_ID', desc: 'id is missing or doesn’t match one of your rentals.' },
                  { code: 'BAD_STATUS', desc: 'setStatus called with a status value other than 6 or 8.' },
                  { code: 'NO_BALANCE', desc: 'Not enough wallet balance to rent this service.' },
                  { code: 'MAX_PRICE_EXCEEDED', desc: 'The service costs more than the max_price you set.' },
                  { code: 'TOO_MANY_ACTIVE_RENTALS', desc: 'You’ve hit the concurrent-rental limit on your account.' },
                  { code: 'NO_NUMBERS', desc: 'No number is available for that service right now — try again shortly.' },
                ].map((e) => (
                  <div
                    key={e.code}
                    className="grid grid-cols-1 gap-1 px-3.5 py-2 font-mono text-xs sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-3"
                  >
                    <span className="text-slate-900 dark:text-slate-100">{e.code}</span>
                    <span className="font-sans text-slate-500 dark:text-slate-400">{e.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ---- Get balance ---- */}
            <div id="get-balance" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Get balance</h2>
                <code className="text-xs text-slate-400 dark:text-slate-500">action=getBalance</code>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Retrieve the current USD balance of your DiceSMS wallet.</p>
              <div className="mt-4">
                <ApiCodeBlock label="Request" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=getBalance"`]} />
              </div>
              <div className="mt-3">
                <ApiCodeBlock label="Response" lines={['ACCESS_BALANCE:12.34']} />
              </div>
              <ApiTryItOut baseUrl={stubUrl} action="getBalance" caption="Queries your current live balance" />
            </div>

            {/* ---- Rent a number ---- */}
            <div id="rent-a-number" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Rent a number</h2>
                <code className="text-xs text-slate-400 dark:text-slate-500">action=getNumber</code>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                Acquire a number for a service. Balance isn&apos;t touched until a code actually arrives.
              </p>

              <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Query Parameters</h3>
              <div className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {[
                  { name: 'service', req: true, type: 'string', desc: 'The service code to rent (e.g. "wa" for WhatsApp, "go" for Google) — see the full list via getPrices.' },
                  { name: 'max_price', req: false, type: 'float', desc: 'Reject the rental if the service costs more than this, in USD.' },
                  { name: 'areas', req: false, type: 'string', desc: 'Optional area-code filter, forwarded as-is to whichever provider fulfils the rental. No provider currently configured on this platform honors it — sent for forward compatibility, not guaranteed to narrow anything today.' },
                  { name: 'carriers', req: false, type: 'string', desc: 'Optional carrier filter, forwarded as-is to whichever provider fulfils the rental. Same caveat as areas — not currently honored by any configured provider.' },
                ].map((p) => (
                  <div
                    key={p.name}
                    className="flex flex-col gap-1.5 px-3.5 py-2.5 text-sm sm:grid sm:grid-cols-[7rem_3.5rem_4rem_1fr] sm:items-center sm:gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 sm:contents">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{p.name}</span>
                      {p.req ? (
                        <span className="w-fit rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">REQ</span>
                      ) : (
                        <span className="hidden sm:inline-block" />
                      )}
                      <span className="font-mono text-xs text-indigo-500 dark:text-indigo-400">{p.type}</span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{p.desc}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <ApiCodeBlock label="Request sample" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=getNumber&service=wa&max_price=1.50"`]} />
              </div>
              <div className="mt-3">
                <ApiCodeBlock label="Response" lines={['ACCESS_NUMBER:a1b2c3d4-5e6f-7890-abcd-ef1234567890:12025550148']} />
              </div>
              <ApiTryItOut
                baseUrl={stubUrl}
                action="getNumber"
                extraParams={[
                  { name: 'service', placeholder: 'service (e.g. wa)', required: true },
                  { name: 'max_price', placeholder: 'max_price (optional)' },
                ]}
                caption="Rents a real number — this will hold your balance for it."
                confirmBeforeSend
              />
            </div>

            {/* ---- Get the code ---- */}
            <div id="get-the-code" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Get the code</h2>
                <code className="text-xs text-slate-400 dark:text-slate-500">action=getStatus</code>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                Poll a rental&apos;s status. If the code hasn&apos;t arrived yet, keep polling — or register a{' '}
                <a href="#webhooks" className="text-indigo-600 hover:underline dark:text-indigo-400">
                  webhook
                </a>{' '}
                and skip polling entirely.
              </p>
              <div className="mt-4">
                <ApiCodeBlock label="Request" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=getStatus&id=a1b2c3d4-5e6f-7890-abcd-ef1234567890"`]} />
              </div>
              <div className="mt-3">
                <ApiCodeBlock
                  label="Response"
                  lines={['STATUS_OK:482913        # code received', 'STATUS_WAIT_CODE       # still waiting', 'STATUS_CANCEL          # rental cancelled/expired']}
                />
              </div>
              <ApiTryItOut
                baseUrl={stubUrl}
                action="getStatus"
                extraParams={[{ name: 'id', placeholder: 'rental id', required: true }]}
                caption="Checks a real rental's status."
              />
            </div>

            {/* ---- Cancel / finish a rental ---- */}
            <div id="cancel-a-rental" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Cancel a rental</h2>
                <code className="text-xs text-slate-400 dark:text-slate-500">action=setStatus&amp;status=8</code>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                If no code has arrived and you no longer want the number, cancel it — nothing was charged for it in
                the first place, so there&apos;s nothing to refund.
              </p>
              <div className="mt-4">
                <ApiCodeBlock label="Request" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=setStatus&id=a1b2c3d4-5e6f-7890-abcd-ef1234567890&status=8"`]} />
              </div>
              <div className="mt-3">
                <ApiCodeBlock label="Response" lines={['ACCESS_CANCEL          # cancelled', 'ACCESS_READY           # already resolved, not cancellable', 'BAD_ID                 # id isn’t one of your rentals']} />
              </div>
              <ApiTryItOut
                baseUrl={stubUrl}
                action="setStatus"
                fixedParams={{ status: '8' }}
                extraParams={[{ name: 'id', placeholder: 'rental id', required: true }]}
                caption="Cancels a real rental — this can't be undone."
                confirmBeforeSend
              />

              <div className="mt-7 border-t border-slate-100 pt-6 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Finish a rental early</h3>
                  <code className="text-xs text-slate-400 dark:text-slate-500">action=setStatus&amp;status=6</code>
                </div>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                  Once a code has arrived, this closes the rental out early instead of leaving it to expire on its
                  own — mirrors sms-activate&apos;s &quot;confirm activation&quot; convention. Only works on a
                  rental that&apos;s already received its code; a rental still waiting isn&apos;t eligible.
                </p>
                <div className="mt-4">
                  <ApiCodeBlock label="Request" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=setStatus&id=a1b2c3d4-5e6f-7890-abcd-ef1234567890&status=6"`]} />
                </div>
                <div className="mt-3">
                  <ApiCodeBlock label="Response" lines={['ACCESS_ACTIVATION      # finished', 'ACCESS_READY           # not eligible (still waiting on a code)', 'BAD_ID                 # id isn’t one of your rentals']} />
                </div>
                <ApiTryItOut
                  baseUrl={stubUrl}
                  action="setStatus"
                  fixedParams={{ status: '6' }}
                  extraParams={[{ name: 'id', placeholder: 'rental id', required: true }]}
                  caption="Finishes a real rental early — this can't be undone."
                  confirmBeforeSend
                />
              </div>
            </div>

            {/* ---- Get prices ---- */}
            <div id="get-prices" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">GET</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Get a list of services &amp; prices</h2>
                <code className="text-xs text-slate-400 dark:text-slate-500">action=getPrices</code>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                Every active service and its current price, keyed by service code — the same catalog shown on{' '}
                <Link href="/pricing" className="text-indigo-600 hover:underline dark:text-indigo-400">
                  /pricing
                </Link>
                .
              </p>
              <div className="mt-4">
                <ApiCodeBlock label="Request" lines={[`curl "${stubUrl}?api_key=YOUR_API_KEY&action=getPrices"`]} />
              </div>
              <div className="mt-3">
                <ApiCodeBlock label="Response" lines={['{"wa":"1.10","tg":"0.95","go":"0.30", ...}']} />
              </div>
              <ApiTryItOut baseUrl={stubUrl} action="getPrices" caption="Fetches the real, current price list." />
            </div>

            {/* ---- Webhooks ---- */}
            <div id="webhooks" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-400">EVENT</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Webhooks</h2>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                Register a webhook URL from your{' '}
                <Link href="/profile" className="text-indigo-600 hover:underline dark:text-indigo-400">
                  Profile page
                </Link>{' '}
                to get a real-time HTTP POST the moment a code arrives — no polling required. Each delivery is
                signed with HMAC-SHA256 over the raw body, sent as{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">X-DiceSMS-Signature: sha256=&lt;hex&gt;</code>; verify it with the secret
                shown when you set the webhook up.
              </p>
              <div className="mt-4">
                <ApiCodeBlock
                  label="Webhook payload example (POST)"
                  lines={[
                    '{',
                    '  "event": "sms.received",',
                    '  "rentalId": "a1b2c3d4-5e6f-7890-abcd-ef1234567890",',
                    '  "service": "wa",',
                    '  "code": "482913",',
                    '  "timestamp": "2026-09-02T18:45:02Z"',
                    '}',
                  ]}
                />
              </div>
            </div>

            {/* ---- Full REST API ---- */}
            <div id="full-rest-api" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">DOCS</span>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Full REST API</h2>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                The stub endpoint above covers rentals end-to-end, but the same JSON REST API the dashboard itself
                uses — auth, wallet, referrals, and more — has an interactive Swagger doc at{' '}
                <a href={`${apiUrl}/docs`} className="text-indigo-600 hover:underline dark:text-indigo-400">
                  {apiUrl}/docs
                </a>{' '}
                when the backend is running in development, or on any deployment where an operator has explicitly
                opted in — it&apos;s intentionally not exposed by default in production, since it publishes the
                full API shape including admin routes. It authenticates with a session token from logging in, not an{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">api_key</code>, so
                it&apos;s built for the dashboard&apos;s own use more than third-party scripts — the stub endpoint above
                is the one meant for that.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
