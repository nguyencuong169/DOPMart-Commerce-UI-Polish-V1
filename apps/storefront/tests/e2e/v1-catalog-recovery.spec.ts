import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'catalog-recovery-sku', name: 'Snack kiểm thử', price: 12500, oldPrice: null,
  category: 'snacks', badge: '', isNew: true, isFeatured: false,
  desc: '', unit: 'Gói', brand: 'DOP', origin: '', shelfLife: '', calories: '',
  sugar: '', sodium: '', protein: '', inventory: { quantity: 10 }, imagePath: null,
};
const categories = [{id: 'snacks', name: 'Snack'}, {id: 'drinks', name: 'Đồ uống'}];

for (const width of [390, 1440]) {
  test(`V1 catalog category failure and independent retry at ${width}px`, async ({page}) => {
    let unavailable = true;
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return path === '/api/categories'
        ? unavailable ? route.fulfill({status: 503, json: {message: 'unavailable'}}) : route.fulfill({json: categories})
        : route.fulfill({json: path === '/api/products' ? [product] : []});
    });
    await page.setViewportSize({width, height: 900});
    await page.goto('/products?ui=v1');
    const catalog = page.locator('#catalog-view');
    await expect(catalog.locator('.product-title')).toHaveText(product.name);
    await expect(catalog.getByText('Chưa tải được danh mục', {exact: false})).toBeVisible();
    await expect(catalog.getByRole('button', {name: 'Thử lại'})).toBeVisible();
    const failedRetry = page.waitForResponse(r => r.url().endsWith('/api/categories') && r.status() === 503);
    await catalog.getByRole('button', {name: 'Thử lại'}).click();
    await failedRetry;
    await expect(catalog.getByRole('alert')).toContainText('Chưa tải được danh mục');
    unavailable = false;
    await catalog.getByRole('button', {name: 'Thử lại'}).click();
    await expect(catalog.getByText('Chưa tải được danh mục', {exact: false})).toHaveCount(0);
    await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
    await expect(catalog.locator('.product-title')).toHaveText(product.name);
    await expect(catalog.locator('.price-now')).toHaveText('12.500đ');
  });
}

test('V1 catalog malformed product response retries immediately', async ({page}) => {
  let invalid = true;
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({json: path === '/api/products' ? invalid ? {unexpected: true} : [product] : path === '/api/categories' ? categories : []});
  });
  await page.goto('/products?ui=v1');
  const catalog = page.locator('#catalog-view');
  await expect(catalog.getByText('Chưa tải được sản phẩm', {exact: true}).last()).toBeVisible();
  invalid = false;
  await catalog.getByRole('button', {name: 'Thử lại'}).click();
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
});

test('V1 stale category snapshot stays usable with warning and retry', async ({page}) => {
  let fail = false, updated = false;
  await page.clock.install();
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return path === '/api/categories'
      ? fail ? route.fulfill({status: 503, json: {message: 'unavailable'}})
        : route.fulfill({json: updated ? [{id:'snacks', name:'Snack mới'}] : categories})
      : route.fulfill({json: path === '/api/products' ? [product] : []});
  });
  await page.goto('/products?ui=v1');
  const catalog = page.locator('#catalog-view');
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
  const categoryMenu = catalog.locator('.v1-catalog-category-menu .dop-select-trigger');
  const compact = await categoryMenu.isVisible();
  if (compact) {
    await categoryMenu.click();
    await page.getByRole('option', {name:'Snack', exact:true}).click();
  } else {
    await catalog.locator('.v1-catalog-categories button').filter({hasText:'Snack'}).click();
  }
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
  await catalog.locator('.product-media').click();
  await expect(page).toHaveURL(/\/product\?id=/);
  fail = true;
  await page.clock.fastForward(61_000);
  await page.goBack();
  await expect(catalog.getByText('Chưa cập nhật được danh mục.', {exact:false})).toBeVisible();
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
  fail = false; updated = true;
  await catalog.getByRole('button',{name:'Thử lại'}).click();
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(2);
  if (compact) {
    await expect(categoryMenu).toHaveAccessibleName(/Snack mới/);
    await categoryMenu.click();
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(page.getByRole('option',{name:'Snack mới',exact:true})).toHaveAttribute('aria-selected','true');
    await page.keyboard.press('Escape');
  } else {
    await expect(catalog.locator('.v1-catalog-categories button').filter({hasText:'Snack mới'})).toHaveAttribute('aria-pressed','true');
  }
});

for (const width of [390,1440]) test('V1 catalog reconnect revalidates stale offers and preserves read-only browsing '+width,async({page})=>{
  let state:'initial'|'offline'|'recovered'='initial', reads=0;
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products'){
      reads++;
      if(state==='offline')return route.fulfill({status:503,json:{message:'Unavailable'}});
      return route.fulfill({json:[{...product,price:state==='recovered'?15000:product.price}]});
    }
    return route.fulfill({json:path==='/api/categories'?categories:[]});
  });
  await page.setViewportSize({width,height:900});
  await page.goto('/products?ui=v1');
  const root=page.locator('#catalog-view'),card=root.locator('.commerce-product-card').first();
  await expect(card.locator('.price-now')).toHaveText('12.500đ');
  const add=card.locator('.cart-add-btn');
  await expect(add).toBeEnabled();
  const previous=reads;state='offline';
  await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));});
  await expect(root.getByText('Chưa cập nhật được dữ liệu mới.',{exact:false})).toBeVisible();
  await expect(root.locator('.commerce214-stale')).toHaveAttribute('data-tone','warning');
  expect(reads-previous).toBe(1);
  await expect(card.locator('.price-now')).toHaveText('12.500đ');
  await expect(add).toBeDisabled();
  if(width===1440){
    const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
    await input.fill('Snack kiểm thử');
    await expect(page.locator('.v1-search-quick-add').first()).toBeDisabled();
    await page.keyboard.press('Escape');
  }
  state='recovered';
  await root.locator('.commerce214-stale').getByRole('button',{name:'Thử lại'}).click();
  await expect(card.locator('.price-now')).toHaveText('15.000đ');
  await expect(add).toBeEnabled();
  await expect(root.locator('.commerce214-stale')).toHaveCount(0);
});


test('V1 catalog offline preserves the current page and only clamps after authoritative recovery',async({page})=>{
  let rows=Array.from({length:26},(_,i)=>({...product,id:'offline-'+i,name:'Snack '+i}));
  let calls=0;
  let release:()=>void=()=>{};
  let block:Promise<void>|undefined;
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products'){
      calls++;
      if(block)await block;
      return route.fulfill({json:rows});
    }
    return route.fulfill({json:path==='/api/categories'?categories:[]});
  });
  await page.goto('/products?page=2&ui=v1');
  const root=page.locator('#catalog-view');
  await expect(root.locator('.commerce-product-card')).toHaveCount(2);
  const previous=calls;
  await page.context().setOffline(true);
  await expect(root.getByText('Mất kết nối. Bạn đang xem dữ liệu gần nhất.',{exact:false})).toBeVisible();
  await expect(root.locator('.cart-add-btn').first()).toBeDisabled();
  await expect(root.locator('.commerce214-stale button')).toBeDisabled();
  expect(calls).toBe(previous);
  await expect(page).toHaveURL(/page=2/);
  rows=rows.slice(0,24);block=new Promise<void>(r=>{release=r});
  await page.context().setOffline(false);
  await expect(root.getByText('Đang cập nhật dữ liệu sản phẩm…',{exact:false})).toBeVisible();
  await expect(root.locator('.catalog-result-meta')).toHaveAttribute('data-tone','info');
  await expect(root.locator('.commerce214-stale[data-tone=info]')).toHaveCount(0);
  await expect(page).toHaveURL(/page=2/);
  release();block=undefined;
  await expect(root.locator('.commerce-product-card')).toHaveCount(24);
  await expect(page).not.toHaveURL(/page=2/);
  await expect(root.locator('.cart-add-btn').first()).toBeEnabled();
});

test('V1 catalog a later reconnect during an in-flight refresh gets one trailing read',async({page})=>{
  let reads=0;
  let release!:()=>void;
  const hold=new Promise<void>(r=>{release=r;});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products'){
      const n=++reads;
      if(n===2){await hold;return route.fulfill({status:503,json:{message:'Unavailable'}});}
      return route.fulfill({json:[{...product,price:n>=3?16000:product.price}]});
    }
    return route.fulfill({json:path==='/api/categories'?categories:[]});
  });
  await page.goto('/products?ui=v1');
  const root=page.locator('#catalog-view');
  await expect(root.locator('.price-now')).toHaveText('12.500đ');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>reads).toBe(2);
  await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));});
  release();
  await expect(root.locator('.price-now')).toHaveText('16.000đ');
  expect(reads).toBe(3);
  await expect(root.locator('.commerce214-stale')).toHaveCount(0);
});

test('V1 catalog tabs independently revalidate without sharing stale offer state',async({page,context})=>{
  let price=product.price;
  const other=await context.newPage();
  for(const tab of [page,other]) await tab.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({json:path==='/api/products'?[{...product,price}]:path==='/api/categories'?categories:[]});
  });
  try{
    for(const tab of [page,other]){
      await tab.goto('/products?ui=v1');
      await expect(tab.locator('#catalog-view .price-now')).toHaveText('12.500đ');
    }
    price=17000;
    // Chromium headless can treat both tabs as visible. Explicit window
    // focus events exercise the same return-to-tab handler deterministically.
    await other.bringToFront();
    await other.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(other.locator('#catalog-view .price-now')).toHaveText('17.000đ');
    await page.bringToFront();
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(page.locator('#catalog-view .price-now')).toHaveText('17.000đ');
    for(const tab of [page,other])await expect(tab.locator('#catalog-view .cart-add-btn')).toBeEnabled();
  }finally{await other.close();}
});
