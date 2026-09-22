import toast from 'react-hot-toast';
import { toErrorMessage } from './errorMessage';

/**
 * Fetch wrapper for admin mutation handlers (toggle/delete/dismiss/create
 * actions) that previously fired-and-forgot: `await fetch(...); fetchList();`
 * with no `res.ok` check, so a failed ban/balance-adjustment/service-edit
 * showed no error and the caller's refetch just re-rendered the unchanged
 * data — the admin saw "nothing happened" with no explanation
 * (docs/CODE_REVIEW.md M-6). This throws on a non-ok response or a network
 * failure, after surfacing the failure via the existing toast, so
 * callers can `catch` it to skip their post-mutation refetch instead of
 * masking the failure as a no-op.
 *
 * `toastMessages` is optional — pass it for actions the admin explicitly
 * triggered and is waiting on (Add/Save forms in particular) to show a
 * loading toast that morphs into success/error via react-hot-toast's toast
 * id update, instead of a silent success. Left unset, behavior is unchanged:
 * silent on success, an error toast only on failure — the right choice for
 * background/list-row actions (toggle, delete) that already have their own
 * visual feedback (the row updating).
 */
export async function mutate(
  url: string,
  init?: RequestInit,
  toastMessages?: { loading: string; success: string },
): Promise<Response> {
  const toastId = toastMessages ? toast.loading(toastMessages.loading) : undefined;

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    const message = 'Could not reach the server. Please try again.';
    toast.error(message, toastId !== undefined ? { id: toastId } : undefined);
    throw new Error(message);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = toErrorMessage(data?.message, 'Something went wrong.');
    toast.error(message, toastId !== undefined ? { id: toastId } : undefined);
    throw new Error(message);
  }
  if (toastId !== undefined) {
    toast.success(toastMessages!.success, { id: toastId });
  }
  return res;
}
