const express = require('express');
const { z } = require('zod');
const { getTenantModel } = require('../db/masterConnection');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { invalidateTenantCache } = require('../middleware/resolveTenant');

const router = express.Router();

const brandingSchema = z.object({
  companyName: z.string().min(2).max(100).optional(),
  logoUrl: z.string().url().optional().or(z.literal('')),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

router.patch('/branding', authenticate, authorize('branding', 'update'), async (req, res, next) => {
  try {
    const updates = brandingSchema.parse(req.body);
    const Tenant = getTenantModel();

    const setFields = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        setFields[`branding.${key}`] = value;
      }
    }

    const tenant = await Tenant.findByIdAndUpdate(
      req.tenant._id,
      { $set: setFields },
      { new: true }
    ).lean();

    invalidateTenantCache(req.tenant.slug);
    return res.json({ branding: tenant.branding });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
