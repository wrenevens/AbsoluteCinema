import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { migrationBundle } from './local-bank.mjs';

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const port = Number(process.argv[2] ?? 5187);
createServer(async (request, response) => {
  if (request.url !== '/') {
    response.writeHead(404).end();
    return;
  }
  const sql = await migrationBundle();
  const smoke = await readFile(
    new URL('../supabase/tests/hosted-smoke.sql', import.meta.url),
    'utf8',
  );
  const future = await readFile(
    new URL('../supabase/tests/hosted-future.sql', import.meta.url),
    'utf8',
  );
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(
    `<title>AP Bank migration preview</title><h1>AP Bank migration preview</h1><textarea aria-label="Migration SQL" rows="30" cols="100">${escapeHtml(sql)}</textarea><textarea aria-label="Hosted smoke SQL" rows="15" cols="100">${escapeHtml(smoke)}</textarea><textarea aria-label="Hosted Future Lab SQL" rows="15" cols="100">${escapeHtml(future)}</textarea>`,
  );
}).listen(port, '127.0.0.1', () =>
  console.log(`AP Bank migration preview at http://127.0.0.1:${port}/`),
);
