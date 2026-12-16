import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { Product } from '../../src/types';

const categories = [
  { id: 'snacks', name: 'Snack', icon: 'uploads/categories/snacks.webp' },
  { id: 'drinks', name: 'Đồ uống', icon: 'uploads/categories/drinks.webp' },
  { id: 'candy', name: 'Bánh kẹo', icon: 'uploads/categories/candy.webp' },
  { id: 'combo', name: 'Combo', icon: 'uploads/categories/combo.webp' },
];
function product(id: string, name: string, category: string, extra: Partial<Product> = {}): Product {
  return {
    id, name, category, price: 12000, oldPrice: null, badge: '',
    isNew: false, isFeatured: false, desc: '', unit: 'Gói', brand: 'DOP',
    origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
    inventory: { quantity: 20 }, imagePath: null, ...extra,
  };
}
const products = [
  product('milk', 'TH true MILK ít đường', 'drinks', {
    homeShelf: 'new', imagePath: 'uploads/products/sku-00355/packshot.webp',
  }),
  product('jelly', 'Kẹo dẻo Boom dâu', 'candy', {
    homeShelf: 'new', imagePath: 'uploads/products/sku-27990/studio-product.webp',
  }),
  product('drink', 'Red Bull', 'drinks', {
    homeShelf: 'sale', oldPrice: 15000, imagePath: 'uploads/products/sku-04990/can.webp',
  }),
  product('combo:demo', 'Combo văn phòng', 'combo', {
    comboItems: [{ productId: 'milk', qty: 1 }, { productId: 'jelly', qty: 1 }],
  }),
  product('best', 'Red Bull lốc', 'drinks', {
    homeShelf: 'best', imagePath: 'uploads/products/sku-04990/packshot.webp',
  }),
];
const artwork = new Set([...categories.map(c => c.icon), ...products.flatMap(p => p.imagePath ? [p.imagePath] : [])]);

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    const responses: Record<string, unknown> = {
      '/api/categories': categories,
      '/api/products': products,
      '/api/combos': [],
      '/api/promotions': [],
    };
    return route.fulfill({ json: responses[pathname] ?? [] });
  });
  await page.route('**/uploads/**', route => {
    const relative = new URL(route.request().url()).pathname.slice(1);
    return artwork.has(relative)
      ? route.fulfill({ path: fileURLToPath(new URL('../../../api/' + relative, import.meta.url)) })
      : route.fulfill({ status: 404, body: '' });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('one chromatic canvas connects section rails, changes with hero and stays home-only', async ({ page }, info) => {
  await page.goto('/');
  const layout = page.locator('.storefront-layout');
  const home = page.locator('#storefront-view');
  const hero = page.locator('#hero-section');
  await expect(layout).toHaveAttribute('data-design-pattern', 'chromatic-runway');
  await expect(layout).toHaveAttribute('data-surface-ready', 'true');
  await expect(home.locator('#new-shelf .product-card')).toHaveCount(2);
  await expect(home.locator('#best-shelf')).toBeVisible();

  const pigments: string[] = [];
  for (let i = 0; i < 3; i++) {
    await hero.locator('.campaign-tab').nth(i).click();
    await expect(layout).toHaveAttribute('data-home-theme', ['brand', 'value', 'break'][i]);
    const scene = await layout.evaluate(el => {
      const css = getComputedStyle(el);
      const layer = getComputedStyle(el, '::before');
      return {
        pigment: css.getPropertyValue('--runway-pigment').trim(),
        origin: parseFloat(css.getPropertyValue('--runway-origin')),
        image: layer.backgroundImage, pointerEvents: layer.pointerEvents,
        end: document.querySelector('#hero-section')!.getBoundingClientRect().bottom - el.getBoundingClientRect().top,
      };
    });
    pigments.push(scene.pigment);
    expect(scene.image).toContain('radial-gradient');
    expect(scene.pointerEvents).toBe('none');
    expect(Math.abs(scene.origin - scene.end)).toBeLessThanOrEqual(1);
  }
  expect(new Set(pigments).size).toBe(3);
  for (const section of await home.locator('.commerce-shelf, #categories-bar, #promo-banners, #group-order-banner').all()) {
    await expect(section).toHaveCSS('background-image', 'none');
    await expect(section).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
  const shelf = home.locator('#new-shelf');
  const drink = shelf.locator('[data-product-category="drinks"] .product-media');
  const candy = shelf.locator('[data-product-category="candy"] .product-media');
  const [drinkStage, candyStage] = await Promise.all([
    drink.evaluate(el => getComputedStyle(el).backgroundImage),
    candy.evaluate(el => getComputedStyle(el).backgroundImage),
  ]);
  expect(drinkStage).toContain('radial-gradient');
  expect(candyStage).not.toEqual(drinkStage);
  await expect(shelf.locator('.cart-add-btn').first()).toBeEnabled();
  const combo = home.locator('.commerce-combo-card').first();
  await expect(combo).toHaveCSS('border-top-style', 'solid');
  await expect(combo).toHaveCSS('border-top-width', '1px');
  const footer = layout.locator('.site-footer');
  await expect(footer).toHaveCSS('background-image', /linear-gradient/);
  await expect(footer).toHaveCSS('position', 'static');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await hero.locator('.campaign-tab').first().click();
  await page.evaluate(async () => {
    for (const el of document.querySelectorAll('[data-reveal]')) el.setAttribute('data-reveal-state', 'visible');
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(image => {
      image.loading = 'eager';
      return image.decode().catch(() => undefined);
    }));
  });
  await page.screenshot({ path: info.outputPath('chromatic-runway.png'), fullPage: true, animations: 'disabled' });
  await hero.locator('.campaign-cta').click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(layout).not.toHaveAttribute('data-design-pattern', /.+/);
  await expect(layout).not.toHaveAttribute('data-home-theme', /.+/);
  await expect(layout.locator('.campaign-surface')).toHaveCount(0);
  await expect(layout.locator('.site-footer')).toHaveCSS('background-image', 'none');
});
