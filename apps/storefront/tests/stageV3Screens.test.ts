import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = (path: string) => read('assets/styles-v3/' + path).replace(/\/\*[\s\S]*?\*\//g, '');

describe('V3 screens', () => {
  it('does not render breadcrumbs anywhere in V3, including shared routes', () => {
    const shared = read('components/common/BreadcrumbTrail.vue');
    expect(shared).toMatch(/const showBreadcrumb = __STOREFRONT_DESIGN__ !== ["']v3["']/);
    expect(shared).toContain('<nav v-if="showBreadcrumb"');
    expect(read('pages/CatalogPage.vue')).not.toContain('v-if="v3 && v2Combo" :parents');
    expect(read('components/common/GroupStudioShell.vue')).toContain('class="gs-link gs-route-return">{{ backLabel }}');
    expect(read('pages/ProductDetailPage.vue')).toContain('v3-pdp-return-row');
  });

  it('keeps the V3 seller workspace breadcrumb-free without changing V1', () => {
    const v3 = read('design-v3/StageSellerConsole.vue');
    expect(v3).not.toContain('BreadcrumbTrail');
    expect(v3).toContain('<CustomerNav current="seller"');
    expect(read('pages/SellerConsolePage.vue')).toMatch(/<BreadcrumbTrail[^>]+current="Gian hàng của tôi"/);
  });

  it('keeps the floor shadow painted on single packs', () => {
    // product-cards.css hides .product-media::after, so the V3 rule has to show it again.
    const floors = [...css('components/product-tones-v2.css').matchAll(/([^{}]*::after[^{}]*)\{([^}]*--v2-pack-floor[^}]*)\}/g)];
    expect(floors.length).toBeGreaterThan(0);
    expect(floors.some(([, selector, body]) => selector!.includes('.product-media') && /display:\s*block/.test(body!))).toBe(true);
  });

  it('lists single products only on product and suggestion shelves', () => {
    expect(read('pages/CartPage.vue')).toContain("!(v3 && p.category === 'combo')");
    expect(read('pages/AccountPage.vue')).toMatch(/__STOREFRONT_DESIGN__ === "v3" \? products\.filter\(\(p\) => p\.category !== "combo"\)/);
    expect(read('pages/CatalogPage.vue')).toContain('hiddenCombos');
  });

  it('loads page motion, and only when motion is welcome', () => {
    const name = 'components/stage-page-motion-v3.css';
    expect(css('main.css')).toContain(name);
    const sheet = css(name);
    const open = sheet.indexOf('@media (prefers-reduced-motion:no-preference)');
    const keyframes = sheet.indexOf('@keyframes');
    expect(sheet.slice(0, open).trim()).toBe('');
    expect(sheet.slice(open, keyframes)).toMatch(/animation:/);
    expect(sheet.slice(keyframes)).not.toMatch(/animation(-name)?:/);
  });

  it('never fades content while scrolling', () => {
    const settle = /@keyframes v3-stage-settle\s*\{((?:[^{}]*\{[^}]*\})+)\s*\}/.exec(css('components/stage-page-motion-v3.css'))![1]!;
    expect(settle).toContain('translate');
    expect(settle).not.toContain('opacity');
  });

  it('covers every stage route with an entrance', () => {
    const sheet = css('components/stage-page-motion-v3.css');
    for (const hook of ['v2-catalog-stage-line', 'v2-combo-stage-layout', 'v2-deals-stage-inner', 'v2-pdp', 'v2-cart', 'v2-checkout',
      'v2-auth-form', 'v2-account-greeting', 'v2-orders-board', 'v2-group-hero-grid', 'group-studio', 'v2-office-hero', 'v2-not-found-copy'])
      expect(sheet, hook).toContain('.' + hook);
  });
});
