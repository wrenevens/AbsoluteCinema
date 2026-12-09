# AP Bank

**With you to the future**

A school-project bank with simulated VND. PostgreSQL owns the journal, balances, cash custody, QR approvals, reporting, and audit records. The React app provides personal banking, merchant checkout, and staff operations.

## Run locally

From `supabase/ap-bank`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://127.0.0.1:5173`. **Explore the local demo** starts an in-memory PostgreSQL simulation seeded with fictional accounts. Select a personal, merchant, or staff persona from the top bar. The simulation applies the same SQL migrations as the hosted backend. Restarting the dev server resets its data.

```powershell
npm.cmd test
npm.cmd run build
```

## Hosted Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Use the public publishable key only. The frontend production build uses Supabase directly. Its local PostgreSQL demo is available through the dev server.

The migrations under `supabase/migrations` install private AP Bank modules and five prefixed RPC functions. Apply them in order on a fresh database. All nine migrations are installed in the **Payment - AbsoluteCinema Project** via the SQL Editor. Before a future CLI push, use `supabase migration list --linked` and register the already-applied versions if they are missing:

```powershell
$apBankMigrations = '20261206000100', '20261206000200', '20261206000300', '20261206000400', '20261206000500', '20261206000600', '20261206000700', '20261206000800', '20261206000900'
foreach ($migration in $apBankMigrations) {
  supabase migration repair $migration --status applied --linked
  if ($LASTEXITCODE -ne 0) { break }
}
```

The hosted Auth redirect list includes `http://127.0.0.1:5173/` for the default dev server and `http://127.0.0.1:5175/` for the preview. Open the confirmation or recovery link in the same browser profile that requested it to complete the PKCE exchange.

For email delivery to general test addresses, go to Authentication → Emails → SMTP Settings. Use `smtp.gmail.com` on port `587`, **AP Bank** as the sender name, the Gmail address as both sender address and username, and its Google App Password as the SMTP password. Enter the password directly in Supabase. The local demo works while mail setup is pending.

After the intended operator signs up and verifies their email, a project administrator can run `supabase/setup/promote-owner.sql` with that user's ID. The operator can then manage staff permissions in the app.

Owners and operators can provision accounts for verified Auth users whose administrator-controlled app metadata contains `"ap_bank_test": true`. Operators can add simulated funds to those test accounts. Journal corrections require the bank owner role. In Operations, transaction searches accept a date range in Vietnam time.

The public `ap_bank_health` RPC reports the installed backend version. Run `supabase/tests/hosted-smoke.sql` from the project SQL Editor to test cash acceptance, posting, competing QR attempts, private receipts, and reconciliation. It wraps synthetic identities and money movements in an explicit rollback.

Authenticated callers can use `ap_bank_receipt(account_id, reference)` to retrieve a posted receipt by journal ID. It adds the recipient name for QR payments and uses the same ownership check as the original `ap_bank('receipt', …)` command.

## Future Lab and mobile web

Open **Future Lab** in the sidebar or mobile bottom navigation. Start with Student life, First shop, or a custom scenario. Each scenario saves its own starting date, wallet, product activity, and calendar. The Student template includes payday, rent, and a laptop goal. The First shop template includes sales, supply costs, and an equipment goal.

- **Save:** Move money in or out of monthly-interest savings, set up goal pockets, and open 30-, 90-, or 180-day term deposits. A term pays its principal and interest at maturity. Early release returns the principal.
- **Automate:** Choose payday savings and merchant reserve percentages. Apply purchase round-ups to savings when there is enough money for the round-up. The scanned QR review screen can pass a merchant name and amount to a Future Lab purchase.
- **Borrow:** Get a fixed-interest quote, try a simulated loan, and view every installment. Pay the next installment yourself or use autopay. Unpaid due installments appear in the scenario, and autopay retries on later simulated days.
- **Advance:** Schedule one-time, weekly, and monthly income, sales, or bills. Advance the scenario clock by 7, 30, or 90 days. Review the wallet, savings, and payment events in the timeline.

The authenticated `ap_bank_future(command, input)` RPC uses the separate `ap_future` schema for scenario data. Mutations are serialized per scenario and deduplicated using `request_id`. Scenario purchases, savings, and loans use simulated VND held in that scenario. Run `supabase/tests/hosted-future.sql` in the SQL Editor for a rollback-only test of the calendar, savings, loan payments, replay, and account isolation.

The React app uses one responsive layout for desktop and mobile web. Phone widths get bottom navigation, compact activity rows, and touch-size forms and receipt buttons.

## Try the core workflows

- **Teller deposit:** In Personal demo, request a deposit and copy its reference. Switch to Staff demo, find the request under Cash desk, record the actual counted amount and a custody reference, then post the credit. Return to Personal demo to see the balance and receipt.
- **QR payment:** In Merchant demo, create a payment QR and download the image or copy the reference. Switch to Personal demo and open Scan to pay. Upload the image, take a photo of the displayed QR using a supported device, or paste the reference. Review the recipient and amount, then approve. The standalone bank flow submits the payer's own approved attempt. Switch back to Merchant demo to verify the completed payment.
- **Operations:** Inspect cases, accounts, transactions, and the audit trail. A cash session can be frozen for counting and closed with a variance note. Owners can pause affected commands or invalidate older unposted approvals.

## Scoped Payment Service API

An active integration obtains its own AP Bank key through the Merchant workspace after an owner approves the application. Send requests to `POST /rest/v1/rpc/ap_bank_partner` using the project's public publishable key in `apikey` and JSON with `bank_key`, `command`, and `input`. Application access is scoped to its merchant receiving account. The `bank_key` is an AP Bank credential. Keep it in the calling Payment Service's server environment.

| Command          | Input                                                          |
| ---------------- | -------------------------------------------------------------- |
| `create_payment` | `reference` (UUID), `amount` (whole VND string), `description` |
| `payment_status` | `reference` (UUID)                                             |
| `submit_payment` | `attempt_id` and stable `request_key` (UUIDs)                  |

The first release exposes the integration contract through one credential-verifying RPC. That contract can sit behind an Edge adapter later. Receipts are generated from the authorized journal read and can be printed or saved as PDF. A complete separate Payment Service application, callback delivery, and the optional ATM simulator are future extensions. The outbox records posted events for later consumers.
