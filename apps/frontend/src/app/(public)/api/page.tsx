import { PageHeader } from '@/components/marketing/PageHeader';
import { CodeSnippet } from '@/components/marketing/CodeSnippet';
import { Reveal } from '@/components/Reveal';

const ENDPOINTS = [
  { action: 'getBalance', params: '', response: 'ACCESS_BALANCE:12.34' },
  { action: 'getNumber', params: '&service=wa&max_price=1.50', response: 'ACCESS_NUMBER:{id}:{phone}' },
  { action: 'getStatus', params: '&id={id}', response: 'STATUS_OK:{code} | STATUS_WAIT_CODE | STATUS_CANCEL' },
  { action: 'setStatus', params: '&id={id}&status=8', response: 'ACCESS_CANCEL | ACCESS_READY' },
  { action: 'getPrices', params: '', response: '{"wa":"1.10","tg":"0.95",...}' },
];

const SNIPPET = [
  '# Point any sms-activate-compatible script at this URL —',
  '# just swap in your own key from the Profile page.',
  'GET /stubs/handler_api.php?api_key=YOUR_KEY&action=ACTION_NAME',
];

export default function ApiDocsPage() {
  const restApiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

  return (
    <>
      <PageHeader
        eyebrow="Developers"
        title="Two API surfaces, one account."
        subtitle="A drop-in sms-activate-compatible endpoint for existing automation, plus a fully documented REST API behind the same dashboard."
      />

      <section className="px-6 pb-28">
        <div className="mx-auto grid max-w-5xl gap-12 lg:grid-cols-[1fr_2.2fr]">
          <div className="flex flex-row gap-8 lg:sticky lg:top-24 lg:h-fit lg:flex-col lg:gap-8">
            <Reveal variant="scale">
              <p className="text-4xl font-bold tracking-tight text-white">20</p>
              <p className="mt-1 text-sm text-slate-500">concurrent rentals per account</p>
            </Reveal>
            <Reveal delayMs={80} variant="scale">
              <p className="text-4xl font-bold tracking-tight text-cyan-400">120</p>
              <p className="mt-1 text-sm text-slate-500">requests/minute per IP, both surfaces</p>
            </Reveal>
          </div>

          <div>
            <Reveal>
              <div className="flex items-baseline gap-3">
                <span aria-hidden="true" className="text-4xl font-bold text-white/10">01</span>
                <h2 className="text-xl font-semibold text-white">Legacy / automation-compatible endpoint</h2>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                Point any sms-activate-compatible script at this URL, swapping in the API key from your{' '}
                <a href="/profile" className="text-cyan-400 underline">
                  Profile
                </a>{' '}
                page — no other code changes needed.
              </p>
            </Reveal>
            <Reveal delayMs={100} className="mt-4">
              <CodeSnippet lines={SNIPPET} />
            </Reveal>

            <Reveal delayMs={160} className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-lg shadow-black/20">
              <table className="w-full text-sm">
                <thead className="bg-white/5 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Action</th>
                    <th className="px-4 py-2.5 font-medium">Extra params</th>
                    <th className="px-4 py-2.5 font-medium">Example response</th>
                  </tr>
                </thead>
                <tbody>
                  {ENDPOINTS.map((e) => (
                    <tr key={e.action} className="border-t border-white/5 align-top">
                      <td className="px-4 py-2.5 font-mono text-slate-100">{e.action}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">{e.params || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">{e.response}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>

            <Reveal delayMs={200} className="mt-14">
              <div className="flex items-baseline gap-3">
                <span aria-hidden="true" className="text-4xl font-bold text-white/10">02</span>
                <h2 className="text-xl font-semibold text-white">Full REST API (Swagger)</h2>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                The same API the dashboard itself uses — auth, rentals, wallet, admin — is fully documented at{' '}
                <a href={`${restApiUrl}/docs`} className="text-cyan-400 underline">
                  {restApiUrl}/docs
                </a>
                .
              </p>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
