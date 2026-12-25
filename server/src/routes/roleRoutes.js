import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.post('/', authorize('roles:create'), (req, res, next) => {
  try {
    const role = tenantStore.createRole(req.tenantId, req.auth, req.body || {}, req.ip);
    res.status(201).json(role);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authorize('roles:update'), (req, res, next) => {
  try {
    const role = tenantStore.updateRolePermissions(
      req.tenantId,
      req.auth,
      req.params.id,
      req.body?.permissions || [],
      req.ip
    );
    res.json(role);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/details', authorize('roles:update'), (req, res, next) => {
  try {
    const role = tenantStore.updateRoleDetails(
      req.tenantId,
      req.auth,
      req.params.id,
      req.body || {},
      req.ip
    );
    res.json(role);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('roles:delete'), (req, res, next) => {
  try {
    tenantStore.deleteRole(req.tenantId, req.auth, req.params.id, req.ip);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
