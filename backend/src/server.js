const app = require('./app');
const env = require('./config/env');
const { connectMaster, closeMaster } = require('./db/masterConnection');

async function start() {
  await connectMaster(env.masterMongoUri);
  console.log('Connected to Master MongoDB');

  const server = app.listen(env.port, () => {
    console.log(`TenantOS backend listening on port ${env.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeMaster();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
