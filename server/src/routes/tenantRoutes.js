import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.get('/snapshot', (req, res, next) => {
  try {
    const snapshot = tenantStore.getTenantSnapshot(req.tenantId);
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

router.patch('/branding', authorize('branding:write'), (req, res, next) => {
  try {
    const branding = tenantStore.updateBranding(req.tenantId, req.auth, req.body || {}, req.ip);
    res.json(branding);
  } catch (err) {
    next(err);
  }
});

router.post('/simulate-traffic', authorize('dashboard:view'), (req, res, next) => {
  try {
    const tenant = tenantStore.simulateTraffic(
      req.tenantId,
      req.auth,
      req.body?.requestsCount,
      req.ip
    );
    res.json(tenant);
  } catch (err) {
    next(err);
  }
});

export default router;
