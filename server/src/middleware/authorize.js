import { tenantStore } from '../repositories/tenantStore.js';

/**
 * Granular RBAC middleware enforcing `resource:action` permissions on Express routes.
 */
export function authorize(...requiredPermissions) {
  return (req, res, next) => {
    const granted = req.auth?.permissions || [];
    const hasAll = requiredPermissions.every(
      (perm) => granted.includes('*') || granted.includes(perm)
    );

    if (!hasAll) {
      if (req.tenantId && req.auth) {
        tenantStore.appendAudit(req.tenantId, {
          actorEmail: req.auth.email,
          actorRole: req.auth.roleName,
          action: requiredPermissions[0] || 'rbac:denied',
          resource: req.originalUrl,
          outcome: 'denied',
          ipAddress: req.ip,
          detail: `Blocked by RBAC guard: missing ${requiredPermissions.join(', ')}`,
        });
      }
      return res.status(403).json({
        error: `Permission denied: requires ${requiredPermissions.join(', ')}`,
        required: requiredPermissions,
      });
    }

    return next();
  };
}
