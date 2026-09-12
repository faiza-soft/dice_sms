import 'dotenv/config';

const DEV_JWT_SECRET = 'dev-secret-change-me';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

/**
 * Same shared secret as the NestJS backend and Next.js frontend — if it's
 * ever left unset (or equal to the well-known default) in production,
 * anyone can forge a token with role: 'admin' that this BFF then forwards
 * as authenticated. Fails loudly at boot instead of silently trusting it.
 */
function resolveJwtSecret(): string {
  const secret = required('JWT_SECRET', DEV_JWT_SECRET);
  if (process.env.NODE_ENV === 'production' && secret === DEV_JWT_SECRET) {
    throw new Error(
      'JWT_SECRET must be set to a non-default value in production',
    );
  }
  return secret;
}

/**
 * This BFF is consumed by the native mobile client, which sends no Origin
 * header — so CORS only matters if a browser ever calls it. Default: allow
 * no browser origin at all (`false`). CORS_ORIGIN, a comma-separated
 * allowlist, opens it only to the origins listed — mirrors the backend's
 * own CORS handling instead of the previous wide-open `cors()`.
 */
function resolveCorsOrigins(): string[] | false {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) return false;
  return raw.split(',').map((o) => o.trim());
}

export const config = {
  port: Number(process.env.PORT ?? 4001),
  coreApiUrl: required('CORE_API_URL', 'http://backend:3000'),
  jwtSecret: resolveJwtSecret(),
  corsOrigins: resolveCorsOrigins(),
  rabbitmqUrl: required('RABBITMQ_URL', 'amqp://guest:guest@rabbitmq:5672'),
  minAppVersion: process.env.MIN_APP_VERSION ?? '1.0.0',
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID ?? '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  },
};
