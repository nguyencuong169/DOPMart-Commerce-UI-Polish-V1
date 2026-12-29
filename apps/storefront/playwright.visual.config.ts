import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const v43 = 'http://127.0.0.1:4175';
// The preview specs discover V43 when loaded.
process.env.DOP_COMBO_V43_ORIGIN = v43;
process.env.DOP_WALLET_V43_ORIGIN = v43;
process.env.DOP_GUEST_V43_ORIGIN = v43;

export default defineConfig({
  ...base,
  // The responsive specs set their own widths. Run each once outside the viewport matrix.
  projects: [
    {
      name: 'chromium',
      testMatch: [
        'v1-visual-system.spec.ts',
        'v1-mobile-layout.spec.ts',
        'v1-desktop-layout.spec.ts',
        'market-search-layout.spec.ts',
        'classified-comment-total-v1.spec.ts',
        'classified-notification-target.spec.ts',
        'v1-dropdown-system.spec.ts',
        'prepaid-v1-layout.spec.ts',
        'masthead-polish.spec.ts',
        'navigation.spec.ts',
        'card-identity.spec.ts',
        'home-landing-polish.spec.ts',
        'home-mood.spec.ts',
        'home-visible-card-rows.spec.ts',
        'v1-product-rail-consistency.spec.ts',
        // These suites own their viewport loops and exercise the mocked
        // catalogue/basket and authoritative group read-recovery contracts.
        'v1-fresh-home.spec.ts',
        'v1-smart-cart-control.spec.ts',
        'cart-v1-stock-review.spec.ts',
        'checkout-v1-workspace.spec.ts',
        'checkout-recovery-v1.spec.ts',
        'order-confirmation-v1.spec.ts',
        'guest-checkout-recovery-v1.spec.ts',
        'group-cart-continue.spec.ts',
        'group-checkout-v1-workspace.spec.ts',
        'group-ready-dialog.spec.ts',
        'combo-retail-preview.spec.ts',
        'guest-checkout-v1-response-integrity.spec.ts',
      ],
    },
    ...[1440,390,320].map(width => ({
      name: 'wallet-'+width, testMatch: 'v1-partner-voucher-wallet.spec.ts',
      use: { viewport: { width, height: width===320?568:width===390?844:900 } },
    })),
    // Mock only browser availability, cancellation and UI locking. Real WebAuthn runs in commerce-integration.
    { name: 'auth-method-v1', testMatch: 'auth-v1-reliability.spec.ts', grep: /\bpasskey\b/i },
    { name: 'order-history-v1', testMatch: 'customer-order-pagination.spec.ts', grep: /\bV1\b|\bv1:/ },
    { name: 'hero', testMatch: 'hero.spec.ts' },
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
