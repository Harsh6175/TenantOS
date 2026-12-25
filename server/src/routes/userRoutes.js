import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.post('/invite', authorize('users:invite'), (req, res, next) => {
  try {
    const result = tenantStore.inviteUser(req.tenantId, req.auth, req.body || {}, req.ip);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/invitations/:id', authorize('users:invite'), (req, res, next) => {
  try {
    tenantStore.revokeInvitation(req.tenantId, req.auth, req.params.id, req.ip);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/invitations/:id/accept', authorize('users:invite'), (req, res, next) => {
  try {
    const member = tenantStore.acceptInvitationById(req.tenantId, req.auth, req.params.id, req.ip);
    res.json(member);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/role', authorize('users:update_role'), (req, res, next) => {
  try {
    const member = tenantStore.updateMemberRole(
      req.tenantId,
      req.auth,
      req.params.id,
      req.body?.roleId,
      req.ip
    );
    res.json(member);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', authorize('users:suspend'), (req, res, next) => {
  try {
    const member = tenantStore.toggleMemberStatus(req.tenantId, req.auth, req.params.id, req.ip);
    res.json(member);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authorize('users:update_role'), (req, res, next) => {
  try {
    const member = tenantStore.updateMemberProfile(
      req.tenantId,
      req.auth,
      req.params.id,
      req.body || {},
      req.ip
    );
    res.json(member);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('users:remove'), (req, res, next) => {
  try {
    tenantStore.removeMember(req.tenantId, req.auth, req.params.id, req.ip);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
