import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.post('/probe', authorize('security:inspect'), (req, res, next) => {
  try {
    const result = tenantStore.runIsolationProbe(
      req.tenantId,
      req.auth,
      req.body?.targetTenantId,
      req.ip
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs/export', authorize('audit:read'), (req, res, next) => {
  try {
    const logs = tenantStore.exportAuditLogs(req.tenantId);
    res.json({ tenantId: req.tenantId, exportedAt: new Date().toISOString(), logs });
  } catch (err) {
    next(err);
  }
});

router.post('/demo/reset', (_req, res, next) => {
  try {
    const result = tenantStore.resetDemoData();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
