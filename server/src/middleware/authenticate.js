import jwt from 'jsonwebtoken';
import { Membership } from '../models/Membership.js';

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
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    const membership = await Membership.findOne({
      userId: payload.sub,
      tenantId: payload.tenantId,
      status: 'active',
    })
      .setOptions({ bypassTenantIsolation: false })
      .populate('roleId');

    if (!membership || membership.tokenVersion !== payload.tokenVersion) {
      return res.status(401).json({ error: 'Session expired or revoked' });
    }

    req.auth = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      roleId: membership.roleId._id,
      roleName: membership.roleId.name,
      permissions: membership.roleId.permissions,
    };

    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
