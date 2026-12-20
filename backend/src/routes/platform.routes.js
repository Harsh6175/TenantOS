const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const env = require('../config/env');
const { getTenantModel } = require('../db/masterConnection');
const { seedTenant } = require('../db/seedTenant');

const router = express.Router();

const createTenantSchema = z.object({
  companyName: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/, 'Slug must be lowercase alphanumeric/hyphens')
    .refine((val) => !['www', 'api', 'admin', 'app'].includes(val), 'Reserved subdomain'),
  adminName: z.string().min(2).max(80),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(6).max(100),
  branding: z
    .object({
      logoUrl: z.string().url().optional().or(z.literal('')),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    })
    .optional(),
});

router.get('/tenants/:slug/availability', async (req, res, next) => {
  try {
    const slug = req.params.slug.toLowerCase();
    const Tenant = getTenantModel();
    const existing = await Tenant.exists({ slug });
    return res.json({ slug, available: !existing });
  } catch (err) {
    return next(err);
  }
});

router.post('/tenants', async (req, res, next) => {
  try {
    const data = createTenantSchema.parse(req.body);
    const Tenant = getTenantModel();

    const existing = await Tenant.findOne({ slug: data.slug });
    if (existing) {
      return res.status(409).json({ error: 'Subdomain is already taken' });
    }

    const dbName = `tenant_${data.slug.replace(/-/g, '_')}`;
    const tenant = await Tenant.create({
      name: data.companyName,
      slug: data.slug,
      dbName,
      branding: {
        companyName: data.companyName,
        logoUrl: data.branding?.logoUrl || '',
        primaryColor: data.branding?.primaryColor || '#2563eb',
        secondaryColor: data.branding?.secondaryColor || '#1e293b',
      },
    });

    const { adminUser, adminRole } = await seedTenant({
      dbName,
      adminName: data.adminName,
      adminEmail: data.adminEmail,
      adminPassword: data.adminPassword,
    });

    const token = jwt.sign(
      {
        userId: adminUser._id.toString(),
        tenantId: tenant._id.toString(),
        tenantSlug: tenant.slug,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    return res.status(201).json({
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        branding: tenant.branding,
      },
      user: {
        id: adminUser._id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminRole.name,
        permissions: adminRole.permissions,
      },
      token,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
