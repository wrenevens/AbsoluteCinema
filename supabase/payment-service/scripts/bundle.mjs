import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
for (const name of ['payments-api', 'payments-worker'])
  await build({
    entryPoints: [
      new URL(`../supabase/functions/${name}/index.ts`, import.meta.url).pathname.replace(
        /^\/([A-Z]:)/,
        '$1',
      ),
    ],
    outfile: new URL(`../dist/${name}.ts`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'),
    bundle: true,
    platform: 'neutral',
    format: 'esm',
    target: 'es2022',
    external: ['npm:postgres@3.4.7'],
  });
