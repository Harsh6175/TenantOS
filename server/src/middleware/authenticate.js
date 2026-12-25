import { tenantStore } from '../repositories/tenantStore.js';
import { verifyAccessToken } from '../utils/crypto.js';

/**
 * Verifies the Bearer JWT access token and validates tokenVersion against the
 * user's active tenant membership so revoked sessions fail immediately.
 */
export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = header.slice(7).trim();
    const payload = verifyAccessToken(token);

    const found = tenantStore.findActiveMembershipForAuth(payload.sub, payload.tenantId);
    if (!found || found.membership.tokenVersion !== payload.tokenVersion) {
      return res.status(401).json({ error: 'Session expired or revoked' });
    }

    req.auth = {
      userId: found.user.id,
      email: found.user.email,
      name: found.user.name,
      title: found.user.title,
      mfaEnabled: Boolean(found.user.mfaEnabled),
      tenantId: found.tenant.id,
      tenantSlug: found.tenant.slug,
      roleId: found.role.id,
      roleName: found.role.name,
      permissions: found.role.permissions,
      tokenVersion: found.membership.tokenVersion,
    };

    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
