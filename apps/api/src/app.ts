import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import authRoutes from './routes/authRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import internalRoutes from './routes/internalRoutes.js';
import channelRoutes from './routes/channelRoutes.js';
import whatsappRoutes from './routes/whatsappRoutes.js';
import metaRoutes from './routes/metaRoutes.js';
import { AppError, errorHandler, notFound } from './utils/errors.js';
import { getSystemHealth } from './services/healthService.js';
import { requestContext } from './middleware/requestContext.js';

export function createApp() {
  const app = express();
  if (config.TRUST_PROXY_HOPS > 0) app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(requestContext);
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
        callback(new AppError(403, 'Browser origin is not allowed.', 'CORS_ORIGIN_DENIED'));
      },
      credentials: true
    })
  );
  app.use(
    express.json({
      limit: '1mb',
      verify(req, _res, buffer) {
        (req as any).rawBody = buffer.toString('utf8');
      }
    })
  );

  app.get('/health/live', (_req, res) => {
    res.json({ ok: true, name: 'sunaar-bot-api', status: 'alive' });
  });

  const readinessHandler = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const health = await getSystemHealth();
      res.status(health.ok ? 200 : 503).json({
        ok: health.ok,
        name: health.name,
        status: health.ok ? 'ready' : 'not_ready'
      });
    } catch (error) {
      next(error);
    }
  };
  app.get('/health', readinessHandler);
  app.get('/health/ready', readinessHandler);

  app.use(
    '/api/public',
    rateLimit({
      windowMs: 60_000,
      limit: config.PUBLIC_READ_RATE_LIMIT_PER_MINUTE,
      standardHeaders: true,
      skip: (req) => req.method !== 'GET' && req.method !== 'HEAD'
    }),
    rateLimit({
      windowMs: 60_000,
      limit: config.PUBLIC_RATE_LIMIT_PER_MINUTE,
      standardHeaders: true,
      skip: (req) => req.method === 'GET' || req.method === 'HEAD'
    }),
    publicRoutes
  );
  app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true }), authRoutes);
  app.use(
    '/api/whatsapp',
    rateLimit({ windowMs: 60_000, limit: config.WEBHOOK_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
    whatsappRoutes
  );
  app.use(
    '/api/meta',
    rateLimit({ windowMs: 60_000, limit: config.WEBHOOK_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
    metaRoutes
  );
  if (
    config.NODE_ENV !== 'production' &&
    process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS === '1'
  ) {
    app.use(
      '/api/simulated-channels',
      rateLimit({ windowMs: 60_000, limit: config.PUBLIC_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
      channelRoutes
    );
  }
  app.use(
    '/api/internal',
    rateLimit({ windowMs: 60_000, limit: config.INTERNAL_RATE_LIMIT_PER_MINUTE, standardHeaders: true }),
    internalRoutes
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
