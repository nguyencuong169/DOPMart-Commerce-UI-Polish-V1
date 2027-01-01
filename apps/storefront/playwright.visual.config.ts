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
      grepInvert: /C02 Catalog whole group/,
      testMatch: [
        'v1-visual-system.spec.ts',
        'not-found-v1.spec.ts',
        'v1-mobile-layout.spec.ts',
        'v1-desktop-layout.spec.ts',
        'market-search-layout.spec.ts',
        'market-v1-reliability.spec.ts',
        'seller-v1-recovery.spec.ts',
        'deals-v1-reliability.spec.ts',
        'v1-deals-sections.spec.ts',
        'classified-comment-total-v1.spec.ts',
        'classified-notification-target.spec.ts',
        'v1-dropdown-system.spec.ts',
        'prepaid-v1-layout.spec.ts',
        'prepaid-cards.spec.ts',
        'prepaid-hero-showcase.spec.ts',
        'masthead-polish.spec.ts',
        'v1-global-search-reliability.spec.ts',
        'navigation.spec.ts',
        'card-identity.spec.ts',
        'card-rhythm.spec.ts',
        'home-landing-polish.spec.ts',
        'promo-banner.spec.ts',
        'home-mood.spec.ts',
        'home-visible-card-rows.spec.ts',
        'v1-product-rail-consistency.spec.ts',
        // These suites own their viewport loops and exercise the mocked
        // catalogue/basket and authoritative group read-recovery contracts.
        'v1-fresh-home.spec.ts',
        'v1-home-category-recovery.spec.ts',
        'home-v1-freshness.spec.ts',
        'home-v1-discovery.spec.ts',
        'v1-smart-cart-control.spec.ts', 'v1-async-button-reservations.spec.ts', 'v1-cart-page-stability.spec.ts', 'v1-cart-surface-stability.spec.ts',
        'pdp-pair-recovery-v1.spec.ts',
        'v1-product-detail-recovery.spec.ts',
        'notification-preferences.spec.ts',
        'notifications.spec.ts',
        'cart-v1-stock-review.spec.ts',
        'v1-stock-recovery.spec.ts',
        'checkout-v1-workspace.spec.ts',
        'checkout-recovery-v1.spec.ts',
        'order-confirmation-v1.spec.ts',
        'guest-checkout-recovery-v1.spec.ts',
        'group-cart-continue.spec.ts',
        'group-checkout-v1-workspace.spec.ts',
        'group-ready-dialog.spec.ts',
        'group-invite-polish.spec.ts',
        'combo-retail-preview.spec.ts',
        'guest-checkout-v1-response-integrity.spec.ts',
      ],
    },
    {
      name: 'catalog-v1',
      testMatch: ['catalog-group2.spec.ts','catalog-group3.spec.ts','catalog-polish.spec.ts','catalog-v29.spec.ts','v1-catalog-recovery.spec.ts','v1-catalog-freshness.spec.ts'],
    },
    { name: 'catalog-group-contract-v1', testMatch:'home-v1-freshness.spec.ts',grep:/C02 Catalog whole group/,fullyParallel:true },
    { name: 'v1-checkout-review', testMatch:'checkout-v1-ui-review.spec.ts',grepInvert:/v3 reviews/i },
    { name: 'group-member-tracking-v1', testMatch: 'group-member-tracking.spec.ts', grep: /\bv1\b/i, grepInvert: /\bv3\b/i },
    { name: 'v1-guest-checkout-artwork', testMatch:'guest-checkout.spec.ts',grep:/pickup and delivery options|two product images breathing room/,grepInvert:/\bv3\b|\bv43\b/ },
    {
      name: 'account-pattern-v1',
      testMatch: ['account-v1-reliability.spec.ts','wishlist-sale-unit.spec.ts','seller-rules.spec.ts','prepaid-v1-reliability.spec.ts','prepaid-wallet-v1.spec.ts'],
      grep: /v1/i, grepInvert: /v2|v3|v43/i,
    },
    { name: 'v1-account-menu-history', testMatch: 'v1-audit-followup.spec.ts', grep: /V1 account menu navigates all personal tabs/ },
    { name: 'v1-cart-reliability', testMatch: 'cart-v1-reliability.spec.ts', grep: /V1 personal cart|V1 initial cart|V1 cart committed|V1 resumes during a slow cart/ },
    { name: 'v1-pdp-navigation-recovery', testMatch: 'v1-audit-followup.spec.ts', grep: /V1.*(detail|pair subtotal|PDP|wishlist Back|filtered catalog page two Back|image 404)/i, grepInvert: /V1 account menu navigates all personal tabs/ },
    // Keep existing V1 projects and run only their missing parity cases separately.
    { name: 'wishlist-cross-version', testMatch: 'wishlist-sale-unit.spec.ts', grep: /\bv[23]\b/i },
    { name: 'checkout-review-v3', testMatch: 'checkout-v1-ui-review.spec.ts', grep: /v3 reviews/i },
    {
      name: 'v1-route-recovery',
      testMatch: [
        'v1-awning-login.spec.ts',
        'v1-voucher-revalidation.spec.ts',
        'group-history-v1.spec.ts',
        'production-empty-actions.spec.ts',
      ],
    },
    {
      name: 'v1-confirmation-regression',
      testMatch: ['seller-desktop-workspace.spec.ts','cart-v1-reliability.spec.ts','v1-pro-max-wave45.spec.ts','v1-pro-max-wave123.spec.ts'],
      grep: /V[13] Classifieds route-leave confirmation|V1 lost address create, edit and delete|V1 acknowledged address mutations|V1 address reviewed edit|V1 committed cancellation lost response|V1.*desktop keeps the filtered row|V1.*desktop stock writes once|V1 mobile stock sheet|V1.*seller decision modal|V1 Wave 4-5: Classifieds confirms comment deletion|V1 cart group entry duration|V1 cart remove shows pending|V1 account common fields|V1 account highlights one next action|V1 seller dropdowns match common controls|V1 invalid gift code|V1 seller import preview\/commit|homepage group creation can recover|GRP-02 homepage pending create|V3 homepage links to the shared hub/,
      grepInvert: /V3.*seller decision modal/,
    },
    ...[1440,390,320].map(width => ({
      name: 'wallet-'+width, testMatch: 'v1-partner-voucher-wallet.spec.ts',
      // The extracted-component style checks own their desktop/mobile widths.
      ...(width === 1440 ? {} : { grepInvert: /extracted wallet retains/ }),
      use: { viewport: { width, height: width===320?568:width===390?844:900 } },
    })),
    // Only repeat tests using viewportWidths(). The 390 project also covers 320.
    // Run linked-market/detail, undo and combo recovery once in the default project.
    ...[1440,768,390].map(width => ({
      name: 'smart-components-'+width, testMatch: 'smart-components.spec.ts',
      ...(width === 1440 ? {} : { grep: [
        /Phase 2 (cart button|voucher button|auth button)/,
        /Phase 3 (CartPage SmartCartItemCard|compact CartListContent|combo V1 V3)\b/,
        /Common async button phase matrix/,
      ] }),
      use: {viewport:{width,height:900}},
    })),
    // Mock only browser availability, cancellation and UI locking. Real WebAuthn runs in commerce-integration.
    ...[1440,390].map(width => ({name: 'classified-board-'+width, testMatch: 'classified-feed-layout.spec.ts', use: {viewport:{width,height:900}}})),
    { name: 'auth-method-v1', testMatch: 'auth-v1-reliability.spec.ts', grep: /\bpasskey\b|V1 login success remains authenticated|V1 server expiry immediately unmounts/i },
    { name: 'order-history-v1', testMatch: 'customer-order-pagination.spec.ts', grep: /\bV1\b|\bv1:/ },
    { name: 'hero', testMatch: 'hero.spec.ts' },
    { name: 'hero-contrast-v1', testMatch: 'hero-knockout.spec.ts', grep: /Knockout Tape v1/ },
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
