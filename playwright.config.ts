import { defineConfig, devices } from '@playwright/test';
import { baseURL, coreURL, useComposeWeb, webPort } from './e2e/environment';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  globalSetup: process.env.CI || useComposeWeb ? undefined : './e2e/local-setup.ts',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: useComposeWeb
    ? undefined
    : {
        command: `npm run dev -w apps/web -- --host localhost --port ${webPort} --strictPort${process.env.CI ? '' : ' --bypass-lock'}`,
        url: baseURL,
        env: { VITE_CORE_API_URL: coreURL },
        reuseExistingServer: false,
      },
});
