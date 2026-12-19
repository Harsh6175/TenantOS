function authorize(resource, action) {
  const required = `${resource}:${action}`;

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const permissions = req.user.permissions || [];
    const hasAccess =
      permissions.includes(required) || permissions.includes(`${resource}:manage`);

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Forbidden',
        requiredPermission: required,
      });
    }

    return next();
  };
}

module.exports = { authorize };
