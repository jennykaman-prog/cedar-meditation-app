import { defineConfig, devices } from '@playwright/test';

const PORT = 3101;

/**
 * E2E runs against a production build in STATIC mode (no Supabase env): the real imported CEDAR articles,
 * guest features only. Authenticated flows need a Supabase project and are listed in TESTING notes in README.md.
 * Uses the machine's installed Google Chrome (channel: 'chrome') so no browser download is required.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'retain-on-failure', locale: 'zh-HK', timezoneId: 'Asia/Hong_Kong' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '', NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}` },
  },
});
