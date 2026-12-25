import { env } from './config/env.js';
import { createApp } from './app.js';
import { tenantStore } from './repositories/tenantStore.js';

async function start() {
  await tenantStore.init();
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(
      `[TenantOS API] Listening on http://localhost:${env.port} (storage: ${tenantStore.mode})`
    );
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[TenantOS API] Failed to start:', err);
  process.exit(1);
});
