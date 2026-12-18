// Prints split analytics from the app's database (ADR-033).
// Usage: npm run stats  (reads DB_PATH from .env, default data/studio.db; spends no quota)
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db';
import { formatSummaries, summarizeSplits } from '../src/stats';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

try {
  process.loadEnvFile(resolve(ROOT, '.env'));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const dbPath = resolve(ROOT, process.env.DB_PATH || 'data/studio.db');

// openDb would create an empty file and report nothing, which reads as "no splits".
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Run the app first, or set DB_PATH.`);
  process.exit(1);
}

const db = openDb(dbPath);

console.log(`Splits in ${dbPath}\n`);
console.log(formatSummaries(summarizeSplits(db.listSplitOutcomes())));
db.close();
