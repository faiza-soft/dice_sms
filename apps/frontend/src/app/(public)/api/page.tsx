const ENDPOINTS = [
  { action: 'getBalance', params: '', response: 'ACCESS_BALANCE:12.34' },
  { action: 'getNumber', params: '&service=wa&max_price=1.50', response: 'ACCESS_NUMBER:{id}:{phone}' },
  { action: 'getStatus', params: '&id={id}', response: 'STATUS_OK:{code} | STATUS_WAIT_CODE | STATUS_CANCEL' },
  { action: 'setStatus', params: '&id={id}&status=8', response: 'ACCESS_CANCEL | ACCESS_READY' },
  { action: 'getPrices', params: '', response: '{"wa":"1.10","tg":"0.95",...}' },
];

export default function ApiDocsPage() {
  return (
    <section className="px-6 py-16 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold">API for Developers</h1>
      <p className="mt-2 text-white/70 text-sm">
        odoSMS ships two API surfaces: a modern REST API (used by the dashboard itself, fully
        documented via Swagger) and a drop-in <strong>sms-activate-compatible</strong> endpoint for
        existing automation scripts.
      </p>

      <h2 className="text-lg font-semibold mt-8 mb-2">1. Legacy / automation-compatible endpoint</h2>
      <p className="text-sm text-white/60 mb-4">
        Point any sms-activate-compatible script at this URL, swapping in the API key from your{' '}
        <a href="/profile" className="underline">Profile</a> page — no other code changes needed.
      </p>
      <pre className="bg-white/5 rounded p-3 text-xs overflow-x-auto">
        {`GET /stubs/handler_api.php?api_key=YOUR_KEY&action=ACTION_NAME`}
      </pre>

      <table className="w-full text-sm mt-6">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">Action</th>
            <th className="pb-2">Extra params</th>
            <th className="pb-2">Example response</th>
          </tr>
        </thead>
        <tbody>
          {ENDPOINTS.map((e) => (
            <tr key={e.action} className="border-t border-white/10 align-top">
              <td className="py-2 font-mono">{e.action}</td>
              <td className="py-2 font-mono text-white/60">{e.params || '—'}</td>
              <td className="py-2 font-mono text-white/60">{e.response}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="text-lg font-semibold mt-10 mb-2">2. Full REST API (Swagger)</h2>
      <p className="text-sm text-white/60">
        The same API the dashboard itself uses — auth, rentals, wallet, admin — is fully
        documented at{' '}
        <a href={`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/docs`} className="underline">
          {process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/docs
        </a>
        .
      </p>

      <h2 className="text-lg font-semibold mt-10 mb-2">Concurrency & rate limits</h2>
      <p className="text-sm text-white/60">
        Default concurrent-rental limit is 20 per account (visible on your Profile page).
        Both API surfaces are rate-limited to 120 requests/minute per IP.
      </p>
    </section>
  );
}
