/**
 * Granular RBAC middleware enforcing `resource:action` permissions on Express routes.
 */
export function authorize(...requiredPermissions) {
  return (req, res, next) => {
    const granted = req.auth?.permissions || [];
    const hasAll = requiredPermissions.every(
      (perm) => granted.includes('*') || granted.includes(perm)
    );

    if (!hasAll) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        required: requiredPermissions,
      });
    }

    return next();
  };
}
