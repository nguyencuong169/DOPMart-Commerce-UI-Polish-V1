import {defineConfig} from '@playwright/test';

// Reuse the local dev servers. A single worker owns stock and report deltas.
export default defineConfig({
  testDir:'./tests/e2e',
  testMatch:/guest-checkout(\.live)?\.spec\.ts$/,
  workers:1,
  timeout:60000,
  expect:{timeout:15000},
  use:{
    baseURL:'http://127.0.0.1:5173',
    actionTimeout:15000,
    navigationTimeout:30000,
    launchOptions:{executablePath:process.env.DOP_GUEST_CHROMIUM},
  },
});
