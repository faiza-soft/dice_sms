import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';

function parseVersion(v: string): number[] {
  return v.split('.').map((p) => Number.parseInt(p, 10) || 0);
}

function isOlder(a: number[], b: number[]): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/**
 * Rejects requests from mobile app builds older than MIN_APP_VERSION.
 * The React Native client is expected to send its build version in
 * the `X-App-Version` header on every request.
 *
 * Fails closed: no header is treated the same as too-old, not as
 * grandfathered-in. No mobile client has shipped yet (Phase 2), so there is
 * no legacy population that predates this header to accommodate — the only
 * effect of a missing header today is a spoofable client bypassing the gate.
 */
export function appVersionGate(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const clientVersion = req.header('x-app-version');
  if (!clientVersion) {
    return res.status(426).json({
      error: 'UPGRADE_REQUIRED',
      message:
        'This client is missing a required X-App-Version header. Please update the app.',
      minVersion: config.minAppVersion,
    });
  }

  if (
    isOlder(parseVersion(clientVersion), parseVersion(config.minAppVersion))
  ) {
    return res.status(426).json({
      error: 'UPGRADE_REQUIRED',
      message: `App version ${clientVersion} is no longer supported. Please update to continue.`,
      minVersion: config.minAppVersion,
    });
  }

  next();
}
