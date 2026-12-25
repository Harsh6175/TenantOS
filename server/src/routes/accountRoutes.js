import { Router } from 'express';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.patch('/profile', (req, res, next) => {
  try {
    const session = tenantStore.updateAccountProfile(
      req.auth.userId,
      req.tenantId,
      req.body || {},
      req.ip
    );
    res.json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/revoke-sessions', (req, res, next) => {
  try {
    const session = tenantStore.rotateUserSessions(req.auth.userId, req.tenantId, req.ip);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

export default router;
