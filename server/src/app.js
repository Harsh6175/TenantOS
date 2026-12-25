import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { authenticate } from './middleware/authenticate.js';
import { tenantContext } from './middleware/tenantContext.js';
import { tenantStore } from './repositories/tenantStore.js';
import accountRoutes from './routes/accountRoutes.js';
import apiKeyRoutes from './routes/apiKeyRoutes.js';
import authRoutes from './routes/authRoutes.js';
import billingRoutes from './routes/billingRoutes.js';
import roleRoutes from './routes/roleRoutes.js';
import securityRoutes from './routes/securityRoutes.js';
import tenantRoutes from './routes/tenantRoutes.js';
import userRoutes from './routes/userRoutes.js';

export function createApp() {
  const app = express();

  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: env.nodeEnv === 'production' ? 60 : 500,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'tenantos-api',
      storageMode: tenantStore.mode,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/account', authenticate, tenantContext, accountRoutes);
  app.use('/api/v1/tenant', authenticate, tenantContext, tenantRoutes);
  app.use('/api/v1/users', authenticate, tenantContext, userRoutes);
  app.use('/api/v1/roles', authenticate, tenantContext, roleRoutes);
  app.use('/api/v1/billing', authenticate, tenantContext, billingRoutes);
  app.use('/api/v1/api-keys', authenticate, tenantContext, apiKeyRoutes);
  app.use('/api/v1/security', authenticate, tenantContext, securityRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    const message = err.message || 'Internal server error';
    res.status(status).json({ error: message });
  });

  return app;
}
