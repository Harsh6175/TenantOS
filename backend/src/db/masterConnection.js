const mongoose = require('mongoose');
const tenantSchema = require('../models/master/Tenant');

let masterConn = null;

async function connectMaster(uri) {
  if (masterConn && masterConn.readyState === 1) {
    return masterConn;
  }

  masterConn = await mongoose.createConnection(uri, {
    maxPoolSize: 10,
  }).asPromise();

  masterConn.model('Tenant', tenantSchema);
  return masterConn;
}

function getMasterConnection() {
  if (!masterConn || masterConn.readyState !== 1) {
    throw new Error('Master database is not connected');
  }
  return masterConn;
}

function getTenantModel() {
  return getMasterConnection().model('Tenant');
}

async function closeMaster() {
  if (masterConn) {
    await masterConn.close();
    masterConn = null;
  }
}

module.exports = {
  connectMaster,
  getMasterConnection,
  getTenantModel,
  closeMaster,
};
