import { defineConfig } from '@playwright/test';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
loadEnvConfig(process.cwd());
process.env.SUPERIOR_TEST_JOB_NAMESPACE ??= `browser-${randomUUID().slice(0,8)}`;

export default defineConfig({
  testDir: './tests/superior/browser',
  outputDir: '.tmp/superior-browser',
  workers: 1,
  expect: { timeout:15000 },
  use: {
    actionTimeout: 15000,
    baseURL: 'http://127.0.0.1:3217',
    launchOptions: { executablePath: process.env.SUPERIOR_TEST_BROWSER },
  },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3217',
    url: 'http://127.0.0.1:3217/superior/login',
    reuseExistingServer: false,
    env: process.env.SUPERIOR_TEST_LIVE === '1' ? {SUPERIOR_JOB_NAMESPACE:process.env.SUPERIOR_TEST_JOB_NAMESPACE} : { OWNER_UID: '11111111-1111-4111-8111-111111111111' },
    timeout: 60000,
  },
});
