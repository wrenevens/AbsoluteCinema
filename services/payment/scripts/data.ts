import { config as dotenv } from 'dotenv';
import { readFile, writeFile } from 'node:fs/promises';
import { connectDatabase } from '../src/database.js';
import { exportSnapshot, importSnapshot } from '../src/snapshots.js';
dotenv({ path: new URL('../../../.env', import.meta.url), quiet: true });
dotenv({ quiet: true });
const [command, file] = process.argv.slice(2);
if (!['export', 'import'].includes(command) || !file)
  throw Error('Usage: npm run db:export -- backup.json OR npm run db:import -- backup.json');
const url = process.env.PAY_DATA_SOURCE_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw Error('Missing DATABASE_URL (or PAY_DATA_SOURCE_DATABASE_URL for export)');
if (command === 'import' && process.env.PAY_DATA_SOURCE_DATABASE_URL)
  throw Error('Unset PAY_DATA_SOURCE_DATABASE_URL before importing into the destination database');
const sql = connectDatabase({
  databaseUrl: url,
  sslMode:
    process.env.DATABASE_SSL_MODE === 'verify-full'
      ? 'verify-full'
      : process.env.DATABASE_SSL_MODE === 'disable' &&
          process.env.PAY_LOCAL === 'true' &&
          process.env.NODE_ENV !== 'production'
        ? 'disable'
        : 'require',
});
try {
  if (command === 'export') {
    const snapshot = await exportSnapshot(sql);
    await writeFile(file, JSON.stringify(snapshot), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ exported: true }));
  } else {
    const snapshot = JSON.parse(await readFile(file, 'utf8'));
    await importSnapshot(sql, snapshot);
    console.log(JSON.stringify({ imported: true, bankCredentialsCopied: false }));
  }
} catch {
  console.error(
    'Payment data operation failed. The source was not changed; check connectivity, backup integrity and that the destination is empty. Credentials and payment data were not logged.',
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
