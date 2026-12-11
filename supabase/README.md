# Supabase module: AP Bank

Only AP Bank deploys to Supabase. Its code and migrations remain in `ap-bank/`.
The separate Payment backend is in `../services/payment/`, with deployment
instructions there and a repository-root `render.yaml` for Render PostgreSQL.

From the repository root, use `npm run test:bank` for the bank and
`npm run test:payments` for the standalone payment backend. There is no Payment
Edge Function deployment or shared Bank/Payment database.
