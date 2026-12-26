import {defineConfig} from '@playwright/test';

// Local V1/V3, V43 and admin dev servers share the disposable API.
export default defineConfig({
  testDir:'./tests/e2e',
  testMatch:/combo-retail(-preview|\.live)\.spec\.ts$/,
  workers:1,
  timeout:90000,
  expect:{timeout:15000},
  use:{
    baseURL:'http://127.0.0.1:5173',
    actionTimeout:15000,
    launchOptions:{executablePath:process.env.DOP_COMBO_CHROMIUM},
  },
});
