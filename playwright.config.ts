import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5273', actionTimeout: 10_000 },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5273',
    reuseExistingServer: false,
    // Own ports so a running `npm run dev` does not collide with the test run.
    env: { STUDIO_TEST_MODE: 'e2e', DB_PATH: 'data/e2e.db', PORT: '3101', CLIENT_PORT: '5273' },
  },
});
