import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';

import { config } from './config';
import { logger } from './logger';
import { appVersionGate } from './middleware/appVersionGate';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { pushRouter } from './routes/push';
import { rentalsRouter } from './routes/rentals';
import { startPushConsumer } from './services/pushConsumer';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(pinoHttp({ logger }));
app.use(
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.use(healthRouter);
app.use(appVersionGate);
app.use(authRouter);
app.use(rentalsRouter);
app.use(pushRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND' });
});

app.listen(config.port, () => {
  logger.info(`mobile-bff listening on :${config.port}`);
});

startPushConsumer().catch((err) => logger.error({ err }, 'push consumer failed to start'));
