require('dotenv').config();

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  masterMongoUri: process.env.MASTER_MONGO_URI || 'mongodb://127.0.0.1:27017/tenantos_master',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  baseDomain: (process.env.BASE_DOMAIN || 'localhost').toLowerCase(),
};

module.exports = env;
