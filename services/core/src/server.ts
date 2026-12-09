import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { processRefunds } from './modules/bookings/payment-client.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createBankPaymentClient } from './modules/bookings/bank-payment-client.js';
import { createPaymentCoordinator } from './modules/bookings/payment-coordinator.js';
import { processTicketEmails } from './modules/tickets/ticket-delivery.js';

const app = createApp();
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
const bankPayments =
  config.payment.mode === 'ap-bank'
    ? createPaymentCoordinator(
        db,
        createBankPaymentClient({
          url: config.payment.apiUrl,
          privateJwk: config.payment.privateJwk,
        }),
      )
    : undefined;
const refundTimer = setInterval(() => {
  if (stopping || refundsRunning) return;
  refundsRunning = (bankPayments ? bankPayments.process() : processRefunds(db))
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
  ticketsRunning = processTicketEmails(db)
    .then(({ deferred }) => {
      if (deferred) console.warn(`${deferred} ticket email(s) deferred for retry.`);
    })
    .catch(() => {
      console.warn('Ticket email processing failed; will retry.');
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

async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  clearInterval(cleanupTimer);
  clearInterval(refundTimer);
  clearInterval(ticketTimer);
  server.close(async () => {
    await Promise.all([cleanupRunning, refundsRunning, ticketsRunning]);
    await db.destroy();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
