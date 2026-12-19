const jwt = require('jsonwebtoken');
const env = require('../config/env');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization token' });
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret);

    // Prevent cross-tenant token replay across subdomains.
    if (decoded.tenantSlug !== req.tenant.slug || decoded.tenantId !== req.tenant._id.toString()) {
      return res.status(403).json({ error: 'Token does not belong to this tenant' });
    }

    const { User } = req.tenantModels;
    const user = await User.findById(decoded.userId).populate('role').lean();

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User account is inactive or not found' });
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.role ? user.role.permissions : [],
    };

    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    return next(err);
  }
}

module.exports = { authenticate };
