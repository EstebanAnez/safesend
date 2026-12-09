import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
/** Test-only presenter passcode for the e2e server. Not a secret; never the production value. */
export const E2E_ADMIN_KEY = 'e2e-presenter-passcode';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Only e2e/bad-wifi.spec.ts turns the service worker on (D45).
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { DEMO_ADMIN_KEY: E2E_ADMIN_KEY },
    timeout: 180_000,
  },
});
