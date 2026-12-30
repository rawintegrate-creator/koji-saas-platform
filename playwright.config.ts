import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3109',
    trace: 'off',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npx tsx server.ts',
    url: 'http://127.0.0.1:3109/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      NODE_ENV: 'production',
      PORT: '3109',
      STAFF_SESSION_SECRET: 'koji-playwright-e2e-ephemeral-session-secret-32chars',
      PAYMENT_WEBHOOK_SECRET: 'koji-playwright-e2e-ephemeral-webhook-secret-32chars',
      OWNER_PORTAL_PASSWORD: 'KojiPlaywrightE2E2026!',
    },
  },
});
