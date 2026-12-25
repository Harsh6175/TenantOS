import { Router } from 'express';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authenticate.js';
import { tenantStore } from '../repositories/tenantStore.js';
import { signRefreshToken, verifyRefreshToken } from '../utils/crypto.js';

const router = Router();

function setRefreshCookie(res, session) {
  const refreshToken = signRefreshToken({
    sub: session.user.id,
    tenantId: session.claims.tenantId,
    tokenVersion: session.claims.tokenVersion,
  });
  res.cookie('tenantos_refresh', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post('/login', (req, res, next) => {
  try {
    const { email, password, workspaceSlug } = req.body || {};
    const session = tenantStore.login(email, password, workspaceSlug, req.ip);
    setRefreshCookie(res, session);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/register-workspace', (req, res, next) => {
  try {
    const session = tenantStore.registerWorkspace(req.body || {}, req.ip);
    setRefreshCookie(res, session);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', (req, res, next) => {
  try {
    const token = req.cookies?.tenantos_refresh;
    if (!token) {
      return res.status(401).json({ error: 'Refresh token missing' });
    }
    const payload = verifyRefreshToken(token);
    const found = tenantStore.findActiveMembershipForAuth(payload.sub, payload.tenantId);
    if (!found || found.membership.tokenVersion !== payload.tokenVersion) {
      return res.status(401).json({ error: 'Refresh session revoked' });
    }
    const session = tenantStore.buildAuthSession(payload.sub, payload.tenantId);
    setRefreshCookie(res, session);
    return res.json(session);
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie('tenantos_refresh');
  res.json({ ok: true });
});

router.post('/switch-tenant', authenticate, (req, res, next) => {
  try {
    const { tenantId } = req.body || {};
    const session = tenantStore.switchTenant(req.auth.userId, tenantId, req.ip);
    setRefreshCookie(res, session);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

router.get('/portal/:slug', (req, res, next) => {
  try {
    const portal = tenantStore.getPortalBranding(req.params.slug);
    res.json(portal);
  } catch (err) {
    next(err);
  }
});

router.get('/workspaces', (_req, res, next) => {
  try {
    res.json({ tenants: tenantStore.listPublicTenants() });
  } catch (err) {
    next(err);
  }
});

router.get('/invitations/verify', (req, res, next) => {
  try {
    const info = tenantStore.verifyInvitationToken(req.query.token);
    res.json(info);
  } catch (err) {
    next(err);
  }
});

router.post('/invitations/accept', (req, res, next) => {
  try {
    const session = tenantStore.acceptInvitationToken(req.body || {}, req.ip);
    setRefreshCookie(res, session);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

export default router;
