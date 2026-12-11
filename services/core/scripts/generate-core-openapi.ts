import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { updateCoreOpenApi } from './core-openapi.js';

const filepath = fileURLToPath(new URL('../openai.yaml', import.meta.url));
const metadataPath = new URL('./openapi-metadata.yaml', import.meta.url);
const result = await format(updateCoreOpenApi(readFileSync(metadataPath, 'utf8')), {
  ...(await resolveConfig(filepath)),
  filepath,
});

if (!process.argv.includes('--check')) {
  writeFileSync(filepath, result, 'utf8');
} else if (readFileSync(filepath, 'utf8').replace(/\r\n/g, '\n') !== result) {
  console.error('Core OpenAPI is out of date. Run npm run openapi:generate -w services/core.');
  process.exitCode = 1;
}
