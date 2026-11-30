import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`payment-service listening on http://localhost:${config.port}`);
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await db.destroy();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
