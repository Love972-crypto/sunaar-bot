import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import authRoutes from './routes/authRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import internalRoutes from './routes/internalRoutes.js';
import { errorHandler, notFound } from './utils/errors.js';
import { getSystemHealth } from './services/healthService.js';

export function createApp() {
  const app = express();
  const allowedOrigins = new Set([
    config.WEB_ORIGIN,
    config.WEB_ORIGIN.replace('localhost', '127.0.0.1'),
    config.WEB_ORIGIN.replace('127.0.0.1', 'localhost')
  ]);
  const isAllowedDevelopmentOrigin = (origin: string) => {
    if (config.NODE_ENV === 'production') return false;
    try {
      const { hostname, port } = new URL(origin);
      if (port !== '5173') return false;
      return (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '0.0.0.0' ||
        hostname === '::1' ||
        /^10\./.test(hostname) ||
        /^192\.168\./.test(hostname) ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname) ||
        /^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\./.test(hostname)
      );
    } catch {
      return false;
    }
  };

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin) || isAllowedDevelopmentOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res, next) => {
    try {
      res.json(await getSystemHealth());
    } catch (error) {
      next(error);
    }
  });

  app.use(
    '/api/public',
    rateLimit({ windowMs: 60_000, limit: config.PUBLIC_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
    publicRoutes
  );
  app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true }), authRoutes);
  app.use(
    '/api/internal',
    rateLimit({ windowMs: 60_000, limit: config.INTERNAL_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
    internalRoutes
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
