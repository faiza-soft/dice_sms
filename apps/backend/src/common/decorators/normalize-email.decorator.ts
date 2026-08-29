import { Transform, type TransformFnParams } from 'class-transformer';

/**
 * Email is already treated as a case-insensitive identifier in two places
 * that predate this decorator — the ADMIN_EMAILS check (BR-060) and the
 * self-transfer rejection (BR-042(b), explicitly documented as
 * case-insensitive) — but signup/login/transfer-recipient lookups compared
 * the raw value, so "User@x.com" and "user@x.com" silently behaved as two
 * different identities everywhere except those two checks. This normalizes
 * every email DTO field the same way, consistent with the already-documented
 * intent, before it ever reaches a uniqueness check or a lookup.
 */
export function NormalizeEmail() {
  return Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
}
