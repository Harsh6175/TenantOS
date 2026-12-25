import mongoose from 'mongoose';

/**
 * Mongoose plugin that enforces mandatory `tenantId` scoping on every query
 * to prevent accidental cross-tenant data leakage (IDOR / BOLA).
 */
export function tenantIsolationPlugin(schema) {
  schema.add({
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
  });

  const enforceTenantFilter = function enforceTenantFilter(next) {
    const options = this.getOptions ? this.getOptions() : {};
    if (options.bypassTenantIsolation === true) {
      return next();
    }

    const filter = this.getFilter ? this.getFilter() : {};
    if (!filter.tenantId) {
      return next(
        new Error(
          `[TenantIsolationError] Query on "${this.model?.modelName || 'Unknown'}" rejected: missing mandatory tenantId filter.`
        )
      );
    }
    return next();
  };

  schema.pre('find', enforceTenantFilter);
  schema.pre('findOne', enforceTenantFilter);
  schema.pre('countDocuments', enforceTenantFilter);
  schema.pre('findOneAndUpdate', enforceTenantFilter);
  schema.pre('findOneAndDelete', enforceTenantFilter);
  schema.pre('updateOne', enforceTenantFilter);
  schema.pre('updateMany', enforceTenantFilter);
  schema.pre('deleteOne', enforceTenantFilter);
  schema.pre('deleteMany', enforceTenantFilter);
}
