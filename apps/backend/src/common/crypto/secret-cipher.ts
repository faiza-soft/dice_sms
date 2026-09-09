import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'crypto';
import type { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_LENGTH = 32;
// Fixed, non-secret — scrypt's salt only needs to differ per *purpose*, not
// per secret; CREDENTIALS_ENCRYPTION_KEY itself is what actually has to stay
// secret. A per-value random salt would need to be stored alongside the
// ciphertext for no real security gain here.
const SCRYPT_SALT = 'odosms-provider-credentials-v1';

const DEV_ENCRYPTION_KEY = 'dev-credentials-key-change-me';
const MIN_PRODUCTION_KEY_LENGTH = 32;

/**
 * CREDENTIALS_ENCRYPTION_KEY encrypts real, live provider API credentials
 * (ProviderAccount.apiKeyEncrypted/apiUsernameEncrypted) at rest — unlike
 * the placeholder string this field used to hold, these are now genuine
 * secrets an admin enters via the Add/Edit Provider modal, so an unset or
 * default key in production would leave live third-party credentials
 * recoverable straight from a DB dump. Mirrors resolveJwtSecret's exact
 * fail-loud-in-production pattern (see auth/jwt-secret.ts).
 */
export function resolveCredentialsEncryptionKey(config: ConfigService): string {
  const key = config.get<string>(
    'CREDENTIALS_ENCRYPTION_KEY',
    DEV_ENCRYPTION_KEY,
  );
  if (process.env.NODE_ENV === 'production') {
    if (key === DEV_ENCRYPTION_KEY) {
      throw new Error(
        'CREDENTIALS_ENCRYPTION_KEY must be set to a non-default value in production',
      );
    }
    if (key.length < MIN_PRODUCTION_KEY_LENGTH) {
      throw new Error(
        `CREDENTIALS_ENCRYPTION_KEY must be at least ${MIN_PRODUCTION_KEY_LENGTH} characters in production`,
      );
    }
  }
  return key;
}

function deriveKey(keySecret: string): Buffer {
  return scryptSync(keySecret, SCRYPT_SALT, KEY_LENGTH);
}

/** iv.authTag.ciphertext, each base64 — self-contained, no separate storage needed for the IV/tag. */
export function encryptSecret(plaintext: string, keySecret: string): string {
  const key = deriveKey(keySecret);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return [iv, authTag, encrypted]
    .map((buf) => buf.toString('base64'))
    .join('.');
}

export function decryptSecret(ciphertext: string, keySecret: string): string {
  const [ivB64, tagB64, dataB64] = ciphertext.split('.');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Malformed encrypted credential value');
  }
  const key = deriveKey(keySecret);
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
