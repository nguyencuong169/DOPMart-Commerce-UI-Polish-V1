import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: true, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const products = [
  product('a', 'Snack A'), product('b', 'Snack B'), product('c', 'Snack C'),
  product('sale', 'Snack ưu đãi', { isNew: false, oldPrice: 15000 }),
  // A combo makes the combo shelf the last block, as on the real page.
  product('combo:x', 'Combo X', { category: 'combo', isNew: false, price: 15000, oldPrice: 20000 }),
];
const categories = ['Đồ uống', 'Snack', 'Mì & Ăn liền', 'Bánh kẹo', 'Đồ khô', 'Combo', 'Ưu đãi']
  .map((name, index) => ({ id: `cat-${index}`, name }));

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('all seven categories fit one row from 1280px, with no clipped tile or scroll arrow', async ({ page }) => {
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const track = page.locator('#categories-bar .dop-carousel-track');
    await expect(track.locator('.cat-card')).toHaveCount(7);
    const fit = await track.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const tiles = [...el.querySelectorAll('.cat-card')].map(tile => tile.getBoundingClientRect());
      return {
        overflow: el.scrollWidth - el.clientWidth,
        lastRightOverrun: Math.round(tiles[tiles.length - 1].right - rect.right),
        firstLeftUnderrun: Math.round(rect.left - tiles[0].left),
      };
    });
    expect(fit.overflow, `row overflow at ${width}px`).toBeLessThanOrEqual(0);
    expect(fit.lastRightOverrun, `last tile clipped at ${width}px`).toBeLessThanOrEqual(2);
    await expect(page.getByRole('button', { name: 'Cuộn sang phải' })).toHaveCount(0);
  }
});

test('group banner: gold action, quiet duration picker, and no tinted halo band', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const banner = page.locator('#group-order-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveCSS('background-image', 'none');
  await expect(banner.locator('.dop-select--inverse')).toHaveCount(1);

  const contrast = await banner.evaluate(section => {
    const cta = section.querySelector('.group-banner-cta') as HTMLElement;
    const card = section.querySelector('.group-banner-card') as HTMLElement;
    const toRgb = (css: string) => {
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('2d')!; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const style = getComputedStyle(cta);
    const fill = toRgb(style.backgroundColor);
    const stops = (getComputedStyle(card).backgroundImage.match(/color\([^)]*\)|rgba?\([^)]*\)/g) ?? []).map(toRgb);
    return {
      label: ratio(fill, toRgb(style.color)),
      againstCard: Math.min(...stops.map(stop => ratio(fill, stop))),
      stops: stops.length,
    };
  });
  expect(contrast.stops).toBeGreaterThan(0);
  expect(contrast.label, 'CTA label on its fill').toBeGreaterThanOrEqual(4.5);
  expect(contrast.againstCard, 'CTA fill against the green card').toBeGreaterThanOrEqual(3);
});

test('the last shelf leaves room before the footer, and nothing overflows sideways', async ({ page }) => {
  for (const [width, minGap] of [[1440, 44], [390, 24]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#new-shelf .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('#combo-shelf .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('footer')).toBeAttached();
    const gap = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#storefront-view .commerce-product-card')];
      const last = Math.max(...cards.map(card => card.getBoundingClientRect().bottom));
      return Math.round(document.querySelector('footer')!.getBoundingClientRect().top - last);
    });
    expect(gap, `gap to footer at ${width}px`).toBeGreaterThanOrEqual(minGap);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
