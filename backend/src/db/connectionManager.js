const { getMasterConnection } = require('./masterConnection');
const userSchema = require('../models/tenant/User');
const roleSchema = require('../models/tenant/Role');
const projectSchema = require('../models/tenant/Project');
const billingSchema = require('../models/tenant/Billing');

const tenantModelsCache = new Map();

function registerModels(conn) {
  const getOrCreate = (name, schema) =>
    conn.models[name] ? conn.models[name] : conn.model(name, schema);

  return {
    User: getOrCreate('User', userSchema),
    Role: getOrCreate('Role', roleSchema),
    Project: getOrCreate('Project', projectSchema),
    Billing: getOrCreate('Billing', billingSchema),
  };
}

// Reuses the underlying MongoDB client pool while isolating collections per tenant database.
function getTenantModels(dbName) {
  if (tenantModelsCache.has(dbName)) {
    return tenantModelsCache.get(dbName);
  }

  const masterConn = getMasterConnection();
  const tenantDb = masterConn.useDb(dbName, { useCache: true });
  const models = registerModels(tenantDb);

  tenantModelsCache.set(dbName, models);
  return models;
}

function clearConnectionCache() {
  tenantModelsCache.clear();
}

module.exports = {
  getTenantModels,
  clearConnectionCache,
};
