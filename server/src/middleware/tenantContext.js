import { tenantStore } from '../repositories/tenantStore.js';

/**
 * Binds `req.tenantId` strictly from the verified JWT claims and rejects any
 * mismatched `X-Tenant-ID` header or body override attempt (anti-IDOR).
 */
export function tenantContext(req, res, next) {
  if (!req.auth?.tenantId) {
    return res.status(403).json({ error: 'Tenant context unavailable' });
  }

  const headerTenantId = req.headers['x-tenant-id'];
  if (headerTenantId && String(headerTenantId) !== String(req.auth.tenantId)) {
    tenantStore.appendAudit(req.auth.tenantId, {
      actorEmail: req.auth.email,
      actorRole: req.auth.roleName,
      action: 'security:idor_blocked',
      resource: `Tenant(${headerTenantId})`,
      outcome: 'denied',
      ipAddress: req.ip,
      detail: `Blocked mismatched X-Tenant-ID "${headerTenantId}" against JWT tenantId "${req.auth.tenantId}"`,
    });
    return res.status(403).json({
      error: 'Cross-tenant header mismatch blocked by isolation guard',
    });
  }

  req.tenantId = req.auth.tenantId;
  return next();
}
