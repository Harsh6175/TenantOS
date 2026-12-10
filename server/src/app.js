import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());

  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', service: 'tenantos-api' });
  });

  // Mount tenant-scoped API routes here in Phase 2:
  // app.use('/api/v1/auth', authRoutes);
  // app.use('/api/v1/tenant', authenticate, tenantContext, tenantRoutes);
  // app.use('/api/v1/users', authenticate, tenantContext, userRoutes);
  // app.use('/api/v1/roles', authenticate, tenantContext, roleRoutes);
  // app.use('/api/v1/billing', authenticate, tenantContext, billingRoutes);
  // app.use('/api/v1/audit-logs', authenticate, tenantContext, auditRoutes);

  return app;
}
