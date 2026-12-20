const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const env = require('../config/env');
const { authenticate } = require('../middleware/authenticate');

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const { User } = req.tenantModels;

    const user = await User.findOne({ email: email.toLowerCase() }).populate('role');
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      {
        userId: user._id.toString(),
        tenantId: req.tenant._id.toString(),
        tenantSlug: req.tenant.slug,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    return res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role?.name,
        permissions: user.role?.permissions || [],
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  return res.json({
    user: req.user,
    tenant: {
      id: req.tenant._id,
      slug: req.tenant.slug,
      name: req.tenant.name,
    },
  });
});

module.exports = router;
