import { Router } from 'express';
import { coreApi, withAuth } from '../coreApiClient';
import { logger } from '../logger';
import { asyncHandler } from '../middleware/asyncHandler';

export const rentalsRouter = Router();

function bearer(req: import('express').Request): string | undefined {
  const header = req.header('authorization');
  return header?.startsWith('Bearer ') ? header.slice(7) : undefined;
}

/** Reshapes a core rental record into the leaner payload the mobile UI needs. */
function toMobileRental(r: Record<string, unknown>) {
  return {
    id: r.id,
    service: r.serviceName,
    phone: r.phoneNumber,
    code: r.code ?? null,
    status: r.status,
    costCents: r.costCents,
    expiresAt: r.expiresAt,
  };
}

rentalsRouter.get(
  '/rentals',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.get('/rentals', withAuth(bearer(req)));
      const rentals = Array.isArray(data) ? data.map(toMobileRental) : data;
      res.json(rentals);
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

rentalsRouter.post(
  '/rentals',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post(
        '/rentals',
        req.body,
        withAuth(bearer(req)),
      );
      res.status(201).json(toMobileRental(data));
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

rentalsRouter.post(
  '/rentals/:id/cancel',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post(
        `/rentals/${req.params.id}/cancel`,
        {},
        withAuth(bearer(req)),
      );
      res.json(data);
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

function forwardError(err: unknown, res: import('express').Response) {
  const axiosErr = err as { response?: { status: number; data: unknown } };
  if (axiosErr.response) {
    return res.status(axiosErr.response.status).json(axiosErr.response.data);
  }
  logger.error({ err }, 'core API unreachable');
  res.status(502).json({ error: 'CORE_API_UNREACHABLE' });
}
