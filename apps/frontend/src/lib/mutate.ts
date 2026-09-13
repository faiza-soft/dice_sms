import { toast } from 'sonner';

/**
 * Fetch wrapper for admin mutation handlers (toggle/delete/dismiss actions)
 * that previously fired-and-forgot: `await fetch(...); fetchList();` with no
 * `res.ok` check, so a failed ban/balance-adjustment/service-edit showed no
 * error and the caller's refetch just re-rendered the unchanged data — the
 * admin saw "nothing happened" with no explanation (docs/CODE_REVIEW.md
 * M-6). This throws on a non-ok response or a network failure, after
 * surfacing the failure via the existing sonner toast, so callers can
 * `catch` it to skip their post-mutation refetch instead of masking the
 * failure as a no-op.
 */
export async function mutate(url: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    toast.error('Could not reach the server. Please try again.');
    throw new Error('Could not reach the server.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = data?.message ?? 'Something went wrong.';
    toast.error(Array.isArray(message) ? message.join(', ') : message);
    throw new Error(Array.isArray(message) ? message.join(', ') : message);
  }
  return res;
}
