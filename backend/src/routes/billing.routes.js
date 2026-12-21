const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

const router = express.Router();

const billingUpdateSchema = z.object({
  plan: z.enum(['starter', 'growth', 'enterprise']).optional(),
  billingEmail: z.string().email().optional(),
  seats: z.number().int().min(1).max(10000).optional(),
  paymentMethodLast4: z.string().regex(/^\d{4}$/).optional(),
});

router.use(authenticate);

router.get('/', authorize('billing', 'read'), async (req, res, next) => {
  try {
    const { Billing } = req.tenantModels;
    const billing = await Billing.findOne().lean();
    return res.json({ billing });
  } catch (err) {
    return next(err);
  }
});

router.put('/', authorize('billing', 'update'), async (req, res, next) => {
  try {
    const updates = billingUpdateSchema.parse(req.body);
    const { Billing } = req.tenantModels;
    const billing = await Billing.findOneAndUpdate({}, updates, {
      new: true,
      upsert: true,
      runValidators: true,
    });
    return res.json({ billing });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
