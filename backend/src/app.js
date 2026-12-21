const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { resolveTenant } = require('./middleware/resolveTenant');
const { errorHandler } = require('./middleware/errorHandler');

const platformRoutes = require('./routes/platform.routes');
const publicRoutes = require('./routes/public.routes');
const authRoutes = require('./routes/auth.routes');
const rbacRoutes = require('./routes/rbac.routes');
const brandingRoutes = require('./routes/branding.routes');
const projectRoutes = require('./routes/project.routes');
const billingRoutes = require('./routes/billing.routes');

const app = express();

const escapedDomain = env.baseDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wildcardOriginRegex = new RegExp(`^https?:\\/\\/([a-z0-9-]+\\.)?${escapedDomain}(:\\d+)?$`);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || wildcardOriginRegex.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Root/platform routes do not require a tenant subdomain.
app.use('/api/platform', platformRoutes);
app.use('/api/public', publicRoutes);

// All workspace routes resolve and bind the tenant database first.
app.use('/api/auth', resolveTenant, authRoutes);
app.use('/api/tenant', resolveTenant, brandingRoutes);
app.use('/api/projects', resolveTenant, projectRoutes);
app.use('/api/billing', resolveTenant, billingRoutes);
app.use('/api', resolveTenant, rbacRoutes);

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use(errorHandler);

module.exports = app;
