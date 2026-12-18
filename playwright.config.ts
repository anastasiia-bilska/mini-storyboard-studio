import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5273', actionTimeout: 10_000 },
  webServer: {
    // Playwright starts the web server before globalSetup, so the fresh DB is made here.
    command: 'rm -f data/e2e.db data/e2e.db-wal data/e2e.db-shm && npm run dev',
    url: 'http://localhost:5273',
    reuseExistingServer: false,
    // Own ports and database. Vite still refuses a second dev server for the same folder
    // (vite:command-lock), so stop a running `npm run dev` before `npm run test:e2e`.
    env: { STUDIO_TEST_MODE: 'e2e', DB_PATH: 'data/e2e.db', PORT: '3101', CLIENT_PORT: '5273' },
  },
});
