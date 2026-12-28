// Browser tests of טיפ-אוף on phone-sized Chrome (Android) and Safari (iPhone).
// Against the local test copy by default (npm run test:app). With LIVE_URL set, only live.spec.mjs runs, and it only reads.
import { defineConfig, devices } from '@playwright/test';

const LIVE = process.env.LIVE_URL;
const root = new URL('../..', import.meta.url).pathname;

export default defineConfig({
  testDir: '.',
  testMatch: LIVE ? /live\.spec\.mjs$/ : /(flows|buttons|monkey)\.spec\.mjs$/,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: root + 'playwright-report' }]],
  outputDir: root + 'test-results',
  use: {
    baseURL: LIVE || 'http://127.0.0.1:8787',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
  ],
  webServer: LIVE ? undefined : {
    command: 'npx wrangler dev -c test/e2e/wrangler.test.toml --persist-to test/e2e/.data/state --port 8787 --ip 127.0.0.1',
    url: 'http://127.0.0.1:8787/api/count',
    cwd: root,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
