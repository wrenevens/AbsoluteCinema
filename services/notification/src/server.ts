import { createApp } from './app.js';
import { config } from './config.js';
import pino from 'pino';

const logger = pino({ name: 'notification-service', level: config.logLevel });
const app = createApp();
const server = app.listen(config.port, '0.0.0.0', () => {
  logger.info(
    { port: config.port, deliveryConfigured: config.provider !== 'disabled' },
    'Listening',
  );
});

function shutdown(): void {
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
