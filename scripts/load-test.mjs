import autocannon from 'autocannon';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { format } from 'prettier';

// In-process loopback servers use real Express middleware, without starting workers.
// No database queries, Bank requests, mail deliveries or hosted targets are used.
process.env.NODE_ENV = 'test';
const selected = process.argv[2] || 'all';
if (!['all', 'core', 'payment', 'notification'].includes(selected))
  throw Error('Usage: npm run load:test -- [all|core|payment|notification]');
const amount = 200; // Below each service's normal per-minute rate limit.
const results = [];
try {
  for (const name of ['core', 'payment', 'notification']) {
    if (selected !== 'all' && selected !== name) continue;
    const { createApp } = await import(`../services/${name}/src/app.ts`);
    const app = name === 'payment' ? createApp({ ready: async () => undefined }) : createApp();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const url = `http://127.0.0.1:${server.address().port}/health`;
      const result = await new Promise((resolve, reject) =>
        autocannon({ url, connections: 5, amount, pipelining: 1 }, (error, data) =>
          error ? reject(error) : resolve(data),
        ),
      );
      const passed =
        result.errors === 0 &&
        result.timeouts === 0 &&
        result.non2xx === 0 &&
        result.requests.total === amount;
      results.push({ service: name, passed, result });
      console.log(
        JSON.stringify({
          service: name,
          passed,
          requests: result.requests.total,
          requestsPerSecond: result.requests.average,
          latencyP99Ms: result.latency.p99,
          errors: result.errors,
          timeouts: result.timeouts,
          non2xx: result.non2xx,
        }),
      );
    } finally {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  }
} finally {
  if (selected === 'all' || selected === 'core') {
    const { db } = await import('../services/core/src/db.ts');
    await db.destroy();
  }
}
await mkdir('reports/load', { recursive: true });
await writeFile(
  `reports/load/${selected}.json`,
  await format(
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        scope: 'Loopback health baseline; not business throughput',
        amount,
        connections: 5,
        results,
      },
      null,
      2,
    ),
    { parser: 'json' },
  ),
);
if (results.some((r) => !r.passed)) process.exitCode = 1;
