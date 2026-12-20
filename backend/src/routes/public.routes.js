const express = require('express');
const { resolveTenant } = require('../middleware/resolveTenant');

const router = express.Router();

router.get('/tenant-config', resolveTenant, (req, res) => {
  return res.json({
    id: req.tenant._id,
    slug: req.tenant.slug,
    name: req.tenant.name,
    branding: req.tenant.branding,
  });
});

module.exports = router;
