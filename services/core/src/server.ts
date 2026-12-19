import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { processRefunds } from './modules/bookings/payment-client.js';
import { createBankPaymentClient } from './modules/bookings/bank-payment-client.js';
import { createPaymentCoordinator } from './modules/bookings/payment-coordinator.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { processNotifications } from './modules/notifications/outbox.js';
import { createShowtimeRepository } from './modules/showtimes/showtime.repository.js';
import { startSeatUpdates } from './modules/showtimes/seat-updates.js';

const bank = config.payment.bank;
const bankPayments = bank
  ? createPaymentCoordinator(
      db,
      await createBankPaymentClient({ url: bank.apiUrl, privateJwk: bank.privateJwk }),
    )
  : undefined;
const app = createApp(bankPayments);
const authRepo = createAuthRepository(db);
let cleanupRunning: Promise<void> | undefined;
let stopping = false;
function cleanup(): void {
  if (stopping || cleanupRunning) return;
  cleanupRunning = authRepo
    .cleanupExpiredRegistrations()
    .then(() => undefined)
    .catch(() => {
      console.warn('Pending registration cleanup failed; will retry.');
    })
    .finally(() => {
      cleanupRunning = undefined;
    });
}
const cleanupTimer = setInterval(cleanup, 60_000);
cleanupTimer.unref();
let refundsRunning: Promise<void> | undefined;
const refundTimer = setInterval(() => {
  if (stopping || refundsRunning) return;
  refundsRunning = Promise.all([bankPayments?.process(), processRefunds(db)])
    .then(() => undefined)
    .catch(() => {
      console.warn('Refund processing failed; will retry.');
    })
    .finally(() => {
      refundsRunning = undefined;
    });
}, 10_000);
refundTimer.unref();
let ticketsRunning: Promise<void> | undefined;
const ticketTimer = setInterval(() => {
  if (stopping || ticketsRunning || !config.notification.serviceKey) return;
  ticketsRunning = processNotifications(db, {
    ...config.notification,
    key: config.notification.serviceKey,
  })
    .then(({ deferred }) => {
      if (deferred) console.warn(`${deferred} notification(s) deferred for retry.`);
    })
    .catch(() => {
      console.warn('Notification processing failed; will retry.');
    })
    .finally(() => {
      ticketsRunning = undefined;
    });
}, 10_000);
ticketTimer.unref();
cleanup();
const server = app.listen(config.port, () => {
  console.log(`core-service listening on http://localhost:${config.port}`);
});
const showtimes = createShowtimeRepository(db);
const stopSeatUpdates = startSeatUpdates(server, config.db, config.corsOrigins, async (id) =>
  Boolean(await showtimes.findById(id)),
);

async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  clearInterval(cleanupTimer);
  clearInterval(refundTimer);
  clearInterval(ticketTimer);
  await stopSeatUpdates();
  server.close(async () => {
    await Promise.all([cleanupRunning, refundsRunning, ticketsRunning]);
    await db.destroy();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
