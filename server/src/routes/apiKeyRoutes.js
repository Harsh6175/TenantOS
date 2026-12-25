import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.post('/', authorize('api_keys:create'), (req, res, next) => {
  try {
    const result = tenantStore.createApiKey(req.tenantId, req.auth, req.body || {}, req.ip);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/verify', authorize('api_keys:read'), (req, res, next) => {
  try {
    const result = tenantStore.verifyApiKey(
      req.tenantId,
      req.auth,
      req.body?.rawKey,
      req.body?.requiredScope,
      req.ip
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('api_keys:revoke'), (req, res, next) => {
  try {
    tenantStore.revokeApiKey(req.tenantId, req.auth, req.params.id, req.ip);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
