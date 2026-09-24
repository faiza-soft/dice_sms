// Rejects `//evil.example` (protocol-relative — browsers resolve this as an
// absolute same-scheme URL to another host) and `/\evil.example` (some
// browsers normalize a leading backslash to a slash), while still matching
// every genuine internal path like `/dashboard` or `/admin/users`.
const SAFE_RELATIVE_PATH = /^\/(?!\/|\\)/;

/**
 * Shared by LoginForm, TwoFactorVerifyForm, and GoogleSignInButton's
 * post-authentication redirect handling — a `?redirect=` query param is
 * attacker-controlled (proxy.ts sets it, but anyone can also link straight
 * to `/login?redirect=...`). `redirect.startsWith('/admin')` alone doesn't
 * reject an absolute external URL: for a non-admin user,
 * `"https://evil.example".startsWith('/admin')` is `false`, so `!false`
 * makes it "allowed" and it gets handed straight to `router.push()` —
 * bouncing a just-authenticated user to an attacker's domain right after a
 * real login on the real site (CWE-601, open redirect).
 */
export function resolveSafeRedirect(
  redirect: string | null,
  isAdminArea: boolean,
  fallback: string,
): string {
  if (!redirect || !SAFE_RELATIVE_PATH.test(redirect)) return fallback;
  const inCorrectArea = isAdminArea
    ? redirect.startsWith('/admin')
    : !redirect.startsWith('/admin');
  return inCorrectArea ? redirect : fallback;
}
