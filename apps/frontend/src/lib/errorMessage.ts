/**
 * Nest's default ValidationPipe returns `message` as a string[] when more
 * than one field/decorator fails validation at once — every non-admin form
 * assumed it was always a single string, which either rendered as garbled
 * concatenated text or, for a React text child, just the first element.
 * mutate.ts (the admin mutation wrapper) already handled this inline; this
 * is that same one-line normalization pulled out into a shared helper so
 * every form uses it consistently instead of re-deriving it.
 */
export function toErrorMessage(message: unknown, fallback: string): string {
  if (Array.isArray(message) && message.length > 0) return message.join(', ');
  if (typeof message === 'string' && message) return message;
  return fallback;
}
