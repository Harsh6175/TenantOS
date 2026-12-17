const env = require('../config/env');
const { getTenantModel } = require('../db/masterConnection');
const { getTenantModels } = require('../db/connectionManager');

const tenantCache = new Map();
const CACHE_TTL_MS = 60 * 1000;

function extractSubdomain(req) {
  const hostHeader = (req.headers.host || req.hostname || '').split(':')[0].toLowerCase();

  if (hostHeader && hostHeader !== env.baseDomain && hostHeader.endsWith(`.${env.baseDomain}`)) {
    const sub = hostHeader.slice(0, -(env.baseDomain.length + 1));
    if (sub && sub !== 'www' && !sub.includes('.')) {
      return sub;
    }
  }

  if (env.nodeEnv !== 'production' && req.headers['x-tenant-slug']) {
    return String(req.headers['x-tenant-slug']).trim().toLowerCase();
  }

  return null;
}

function invalidateTenantCache(slug) {
  if (slug) {
    tenantCache.delete(slug.toLowerCase());
  }
}

async function resolveTenant(req, res, next) {
  try {
    const slug = extractSubdomain(req);
    if (!slug) {
      return res.status(400).json({ error: 'Tenant subdomain is required' });
    }

    const cached = tenantCache.get(slug);
    let tenant = null;

    if (cached && cached.expiresAt > Date.now()) {
      tenant = cached.data;
    } else {
      const Tenant = getTenantModel();
      tenant = await Tenant.findOne({ slug }).lean();
      if (tenant) {
        tenantCache.set(slug, { data: tenant, expiresAt: Date.now() + CACHE_TTL_MS });
      }
    }

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    if (tenant.status !== 'active') {
      return res.status(403).json({ error: 'Tenant workspace is suspended' });
    }

    req.tenant = tenant;
    req.tenantModels = getTenantModels(tenant.dbName);
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  resolveTenant,
  extractSubdomain,
  invalidateTenantCache,
};
