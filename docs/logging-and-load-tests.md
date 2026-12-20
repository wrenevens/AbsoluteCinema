# Pino logs and Autocannon

All three Express services use Pino and pino-http. HTTP records contain the
service name, request ID, method, path, status, responseTime and JSON level.
Successful responses use info, 4xx use warn, and 5xx/errors use error. Headers,
bodies and query values are excluded by the shared HTTP serializers, including
cookies, passwords and API keys. Existing correlation IDs and logger levels are
retained. Health probes are intentionally excluded from automatic HTTP logs.
Core startup and background-job warnings also use Pino. Render captures stdout;
there is no file-log dependency on its ephemeral filesystem.

From the repository root after `npm ci`, with the normal Core environment set:

```sh
npm run load:test
npm run load:core
npm run load:payment
npm run load:notification
```

Autocannon runs against real service app factories on ephemeral loopback ports,
without starting their workers. Each run sends 200 GET /health requests with
five connections and pipelining 1. Keeping the batch below the normal rate limit
avoids benchmarking 429 rejection throughput. Rate limits remain enabled.
Payment readiness is an unused injected callback; its health route does not use
a database. Core configuration is required but health does not query PostgreSQL.
No hosted service is targeted, no payment is created, and no email is sent.

Results include throughput, latency percentiles, response codes, errors and
timeouts in `reports/load/<selection>.json`. A run fails for non-2xx responses,
transport errors, timeouts or an incomplete request count.

## Recorded local baseline

| Service | Requests | Connections | p99 latency | Errors/timeouts/non-2xx |
| --- | --- | --- | --- | --- |
| Core | 200 | 5 | 30 ms | 0 / 0 / 0 |
| Payment | 200 | 5 | 9 ms | 0 / 0 / 0 |
| Notification | 200 | 5 | 12 ms | 0 / 0 / 0 |

These short health batches verify the tooling and HTTP stack. They do not measure
database, checkout, refund or Gmail capacity, and are not a production capacity
or SLA claim. Raw results from this run are committed in `reports/load/all.json`.
The shared logger regression test checks that a 503 is logged at error level
while query tokens, cookies and authorization values are absent.
