/**
 * CORS_ORIGIN can be a comma-separated allowlist in production, so this
 * takes just the first origin — the one real browser-facing site URL to
 * build outbound links against (verify-email, reset-password, wallet
 * return-url).
 */
export function resolveSiteUrl(): string {
  return (process.env.CORS_ORIGIN ?? 'http://localhost:3001')
    .split(',')[0]
    .trim();
}
