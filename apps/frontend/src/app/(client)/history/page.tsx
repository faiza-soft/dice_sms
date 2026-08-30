import { redirect } from 'next/navigation';

/** /history was renamed to /rentals — this keeps old links/bookmarks working instead of 404ing. */
export default async function HistoryRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === 'string') qs.set(key, value);
  }
  const suffix = qs.toString();
  redirect(suffix ? `/rentals?${suffix}` : '/rentals');
}
