import { Router } from 'express';
import { authorize } from '../middleware/authorize.js';
import { tenantStore } from '../repositories/tenantStore.js';

const router = Router();

router.patch('/plan', authorize('billing:manage'), (req, res, next) => {
  try {
    const tenant = tenantStore.changePlan(req.tenantId, req.auth, req.body?.plan, req.ip);
    res.json(tenant);
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/:id/pay', authorize('billing:manage'), (req, res, next) => {
  try {
    const invoice = tenantStore.payInvoice(req.tenantId, req.auth, req.params.id, req.ip);
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

export default router;
