import { defineConfig, devices } from '@playwright/test';

// Smoke test e2e : API (Express + Postgres local `cryptex_test`) + front Vite.
const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://morganleblanc@localhost:5432/cryptex_test';
const API_PORT = 3101;
const WEB_PORT = 3100;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx tsx dev/server.ts',
      port: API_PORT,
      env: { DATABASE_URL, PORT: String(API_PORT), JWT_SECRET: 'e2e-secret' },
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      port: WEB_PORT,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
