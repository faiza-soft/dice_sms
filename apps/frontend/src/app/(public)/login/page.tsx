export default function LoginPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold">Log in</h1>
      <p className="mt-2 text-white/70 text-sm">
        Login form goes here — on success, the backend issues a JWT with a{' '}
        <code>role</code> claim, stored in the <code>odosms_token</code> cookie that{' '}
        <code>middleware.ts</code> reads for route access control.
      </p>
    </section>
  );
}
