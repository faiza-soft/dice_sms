import { Router } from 'express';
import { coreApi } from '../coreApiClient';
import { logger } from '../logger';
import { asyncHandler } from '../middleware/asyncHandler';

export const authRouter = Router();

/**
 * Thin proxies to the NestJS AuthModule. Kept separate (instead of a
 * generic catch-all proxy) so each route can add mobile-specific
 * touches later — e.g. also registering a push token on login,
 * or returning a lighter user payload.
 */

authRouter.post(
  '/auth/signup',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post('/auth/signup', req.body);
      res.status(201).json(data);
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

authRouter.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post('/auth/login', req.body);
      res.json(data);
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

authRouter.post(
  '/auth/refresh',
  asyncHandler(async (req, res) => {
    try {
      const { data } = await coreApi.post('/auth/refresh', req.body);
      res.json(data);
    } catch (err) {
      forwardError(err, res);
    }
  }),
);

function forwardError(err: unknown, res: import('express').Response) {
  const axiosErr = err as {
    response?: { status: number; data: unknown };
    message?: string;
  };
  if (axiosErr.response) {
    return res.status(axiosErr.response.status).json(axiosErr.response.data);
  }
  logger.error({ err }, 'core API unreachable');
  res.status(502).json({ error: 'CORE_API_UNREACHABLE' });
}
