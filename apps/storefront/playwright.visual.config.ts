import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const v43 = 'http://127.0.0.1:4175';
// The existing combo fixture discovers V43 when the spec is loaded.
process.env.DOP_COMBO_V43_ORIGIN = v43;

export default defineConfig({
  ...base,
  // The responsive specs set their own widths. Run each once outside the viewport matrix.
  projects: [
    {
      name: 'chromium',
      testMatch: [
        'v1-visual-system.spec.ts',
        'v1-mobile-layout.spec.ts',
        'masthead-polish.spec.ts',
        'navigation.spec.ts',
        'combo-retail-preview.spec.ts',
      ],
    },
    { name: 'hero', testMatch: 'hero.spec.ts', grep: /@visual/ },
  ],
  workers: 2,
  forbidOnly: true,
  timeout: 60_000,
  reporter: 'list',
  use: {
    ...base.use,
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    ...(Array.isArray(base.webServer) ? base.webServer : [base.webServer!]),
    {
      command: 'npm --prefix ../../prototypes/storefront-v43 run preview -- --host 127.0.0.1 --port 4175 --strictPort',
      url: v43,
      reuseExistingServer: false,
    },
  ],
});
