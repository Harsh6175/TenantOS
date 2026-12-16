const bcrypt = require('bcryptjs');
const { PERMISSIONS } = require('../config/permissions');
const { getTenantModels } = require('./connectionManager');

async function seedTenant({ dbName, adminName, adminEmail, adminPassword }) {
  const { User, Role, Billing } = getTenantModels(dbName);

  const adminRole = await Role.create({
    name: 'Admin',
    description: 'Full access to tenant workspace',
    permissions: PERMISSIONS,
    isSystem: true,
  });

  await Role.create({
    name: 'Member',
    description: 'Standard workspace member',
    permissions: ['projects:read', 'projects:create'],
    isSystem: false,
  });

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const adminUser = await User.create({
    name: adminName,
    email: adminEmail,
    passwordHash,
    role: adminRole._id,
  });

  await Billing.create({
    plan: 'starter',
    billingEmail: adminEmail,
    seats: 5,
  });

  return { adminRole, adminUser };
}

module.exports = { seedTenant };
