import { Router } from 'express';
import { coreApi, withAuth } from '../coreApiClient';
import { logger } from '../logger';
import { asyncHandler } from '../middleware/asyncHandler';

export const pushRouter = Router();

function bearer(req: import('express').Request): string | undefined {
  const header = req.header('authorization');
  return header?.startsWith('Bearer ') ? header.slice(7) : undefined;
}

/** Persists the FCM device token via the core API so it survives BFF restarts/redeploys. */
pushRouter.post(
  '/push/register',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post(
        '/push-devices',
        req.body,
        withAuth(bearer(req)),
      );
      res.status(201).json(data);
    } catch (err) {
      const axiosErr = err as { response?: { status: number; data: unknown } };
      if (axiosErr.response)
        return res
          .status(axiosErr.response.status)
          .json(axiosErr.response.data);
      logger.error({ err }, 'core API unreachable');
      res.status(502).json({ error: 'CORE_API_UNREACHABLE' });
    }
  }),
);

pushRouter.delete(
  '/push/register/:deviceToken',
  asyncHandler(async (req, res) => {
    try {
      await coreApi.delete(
        `/push-devices/${req.params.deviceToken}`,
        withAuth(bearer(req)),
      );
      res.status(204).send();
    } catch (err) {
      const axiosErr = err as { response?: { status: number; data: unknown } };
      if (axiosErr.response)
        return res
          .status(axiosErr.response.status)
          .json(axiosErr.response.data);
      logger.error({ err }, 'core API unreachable');
      res.status(502).json({ error: 'CORE_API_UNREACHABLE' });
    }
  }),
);
