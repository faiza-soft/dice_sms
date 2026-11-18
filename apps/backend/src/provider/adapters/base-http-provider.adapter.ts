import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance, CreateAxiosDefaults } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decryptSecret,
  resolveCredentialsEncryptionKey,
} from '../../common/crypto/secret-cipher';

interface CredentialFieldSpec {
  dbField: 'apiKeyEncrypted' | 'apiUsernameEncrypted';
  envVar: string;
}

/**
 * Short-TTL cache for resolveProviderCredentials(), keyed by ProviderAccount
 * id and shared across every adapter instance (module-level, not a class
 * field, so it survives regardless of how many adapter singletons exist).
 * Without this, any code path that calls a provider method once per mapping
 * in a loop (ProviderCostSyncService.stockTick's ~2850 Durian mappings, for
 * one) issues one uncached providerAccount.findUnique per call — the actual
 * cause of the shared dev Postgres server's "too many clients" incidents.
 * invalidateProviderCredentialsCache() bounds staleness to immediate instead
 * of the 5-minute TTL whenever an admin actually changes a credential.
 */
const CREDENTIAL_CACHE_TTL_MS = 5 * 60 * 1000;
const credentialCache = new Map<
  string,
  { value: Record<string, string>; expiresAt: number }
>();

export function invalidateProviderCredentialsCache(accountId: string): void {
  credentialCache.delete(accountId);
}

/**
 * Shared boilerplate for the HTTP-calling wholesale provider adapters
 * (sms-man, tellabot, getatext) — see docs/CODE_REVIEW.md H-2. Deliberately
 * does NOT try to unify error-*interpretation* (each provider's real API
 * signals failure differently: sms-man's error_code/error_msg on HTTP 200,
 * Tell A Bot's status!=='ok', Getatext's validateStatus+its own errorText())
 * — that's genuine per-provider behavior, not duplication. mock.adapter.ts
 * makes no network calls and doesn't extend this.
 *
 * Not itself @Injectable() — never constructed directly by Nest's DI, only
 * the concrete adapters that extend it are.
 */
export abstract class BaseHttpProviderAdapter {
  protected readonly logger = new Logger(this.constructor.name);

  /** Matches ProviderAdapter.name — used as the ProviderAccount lookup key. */
  abstract readonly name: string;

  constructor(
    protected readonly config: ConfigService,
    protected readonly prisma: PrismaService,
  ) {}

  protected createHttpClient(
    baseURL: string,
    extra?: Partial<CreateAxiosDefaults>,
  ): AxiosInstance {
    return axios.create({ baseURL, timeout: 10_000, ...extra });
  }

  /**
   * DB-first credential resolution shared by every HTTP adapter: a real
   * credential set via the admin Providers page (ProviderAccount's
   * encrypted columns, AES-256-GCM — see common/crypto/secret-cipher.ts)
   * always wins over env vars, which exist so an existing env-var
   * deployment keeps working unchanged. `fields` describes each adapter's
   * own 1- or 2-secret shape (sms-man/getatext need just an API key; Tell A
   * Bot needs a username + API key pair) — every field must resolve from
   * the *same* source, DB or env, never a mix of one field from each.
   * Throws a uniform, provider-named error when neither source is fully
   * configured.
   *
   * Looks up by `accountId` (ProviderAccount.id), not this adapter's own
   * `name` — providerName is no longer unique (see ProviderAccount schema
   * comment), so this instance can't assume there's only one row for it.
   */
  protected async resolveProviderCredentials<K extends string>(
    accountId: string,
    fields: Record<K, CredentialFieldSpec>,
    providerLabel: string,
  ): Promise<Record<K, string>> {
    const cached = credentialCache.get(accountId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as Record<K, string>;
    }

    const entries = Object.entries(fields) as [K, CredentialFieldSpec][];

    const select = Object.fromEntries(
      entries.map(([, spec]) => [spec.dbField, true]),
    );
    const account = (await this.prisma.providerAccount.findUnique({
      where: { id: accountId },
      select,
    })) as Record<string, string | null> | null;

    if (account && entries.every(([, spec]) => account[spec.dbField])) {
      const encryptionKey = resolveCredentialsEncryptionKey(this.config);
      const resolved = Object.fromEntries(
        entries.map(([key, spec]) => [
          key,
          decryptSecret(account[spec.dbField]!, encryptionKey),
        ]),
      ) as Record<K, string>;
      credentialCache.set(accountId, {
        value: resolved,
        expiresAt: Date.now() + CREDENTIAL_CACHE_TTL_MS,
      });
      return resolved;
    }

    const envEntries = entries.map(
      ([key, spec]) => [key, this.config.get<string>(spec.envVar)] as const,
    );
    if (envEntries.every(([, value]) => !!value)) {
      const resolved = Object.fromEntries(envEntries) as Record<K, string>;
      credentialCache.set(accountId, {
        value: resolved,
        expiresAt: Date.now() + CREDENTIAL_CACHE_TTL_MS,
      });
      return resolved;
    }

    const envVarNames = entries.map(([, spec]) => spec.envVar).join('/');
    throw new Error(
      `${providerLabel} credentials are not configured — set them via the admin Providers page, or ${envVarNames}.`,
    );
  }

  /** Shared isCatalogLive() body: true if the given resolve call succeeds, false if it throws. */
  protected async isConfiguredCredentialsLive(
    resolve: () => Promise<unknown>,
  ): Promise<boolean> {
    try {
      await resolve();
      return true;
    } catch {
      return false;
    }
  }
}
