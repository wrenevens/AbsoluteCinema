import { defineConfig, devices } from '@playwright/test';

const webPort = process.env.E2E_WEB_PORT ?? '5173';
const baseURL = `http://localhost:${webPort}`;
const coreURL = process.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api/v1';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -w apps/web -- --host localhost --port ${webPort} --strictPort`,
    url: baseURL,
    env: { VITE_CORE_API_URL: coreURL },
    reuseExistingServer: false,
  },
});
