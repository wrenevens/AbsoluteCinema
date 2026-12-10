import { readFile, writeFile } from 'node:fs/promises';
import YAML from 'yaml';
import { paymentOpenApi } from '../src/openapi.js';
const file = new URL('../openai.yaml', import.meta.url),
  spec = paymentOpenApi();
if (process.argv.includes('--check')) {
  const current = YAML.parse(await readFile(file, 'utf8')) as unknown;
  if (JSON.stringify(current) !== JSON.stringify(spec))
    throw Error('Payment OpenAPI is stale; run npm run openapi:generate -w services/payment');
  console.log('Payment OpenAPI matches its Zod schemas and registered routes.');
} else await writeFile(file, YAML.stringify(spec, { lineWidth: 100 }));
