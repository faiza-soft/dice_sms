import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="px-6 py-24 max-w-lg mx-auto text-center text-slate-100">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-2 text-slate-400">The page you&apos;re looking for doesn&apos;t exist.</p>
      <Link href="/" className="mt-6 inline-block underline text-cyan-400">Back to home</Link>
    </section>
  );
}
