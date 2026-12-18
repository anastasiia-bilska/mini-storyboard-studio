import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { openDb } from './db';
import { recover, recoverSplits } from './generation/recovery';
import { defaultDecide, startGeneration } from './generation/simulator';
import { createGeminiClient } from './llm/gemini';
import { testModeDecide, testModeLlm } from './test-mode';

// `npm run dev -w` starts us in server/, so .env and DB_PATH are resolved from the repo root.
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

try {
  process.loadEnvFile(resolve(ROOT, '.env'));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const e2e = process.env.STUDIO_TEST_MODE === 'e2e';
const db = openDb(resolve(ROOT, process.env.DB_PATH || 'data/studio.db'));

recoverSplits(db);

function pickLlm() {
  if (e2e) return testModeLlm;

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) return null;

  return createGeminiClient({ apiKey, model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' });
}

const llm = pickLlm();

const generation = startGeneration(db, {
  decide: e2e ? testModeDecide(db, Math.random) : defaultDecide(Math.random),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

recover(db, generation);

const app = buildApp({ db, llm, generation });
const port = Number(process.env.PORT || 3001);

await app.listen({ port });

console.log(
  `server: http://localhost:${port}${e2e ? ' (e2e test mode)' : ''}${llm ? '' : ' — no GEMINI_API_KEY, splitting disabled'}`,
);
