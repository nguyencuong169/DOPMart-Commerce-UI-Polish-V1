import { openHeaderSearch } from './headerSearch';
import { test, expect } from '@playwright/test';

test('mobile drawer manages focus, navigation and the background',async({page})=>{
  test.skip(page.viewportSize()!.width>=960,'Mobile menu only');
  await page.goto('/');
  const trigger=page.locator('.mobile-menu-btn');
  const dialog=page.getByRole('dialog',{name:'Menu di động'});
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded','true');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Đóng menu'})).toBeFocused();
  await expect(page.locator('.storefront-content')).toHaveAttribute('inert','');
  await dialog.getByRole('button',{name:'Về DOP Mart'}).focus();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('link',{name:'DOP Mart — Trang chủ'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole('link',{name:'Combo',exact:true}).click();
  await expect(page).toHaveURL(/\/products\?category=combo$/);
  await expect(dialog).toBeHidden();
  await trigger.click();
  await page.setViewportSize({width:1024,height:900});
  await expect(dialog).toBeHidden();
  await expect(page.locator('.storefront-layout')).toHaveAttribute('data-drawer-open','false');
});

test('search focus alone keeps navigation; actual viewport occlusion hides it',async({page})=>{
  test.skip(page.viewportSize()!.width>=768,'Bottom mobile navigation only');
  await page.goto('/');
  const layout=page.locator('.storefront-layout');
  const nav=page.locator('.mobile-bnav');
  await openHeaderSearch(page);
  await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('coca');
  await expect(layout).toHaveAttribute('data-keyboard-open','false');
  await expect(nav).toBeVisible();
  await page.evaluate(()=>{
    const viewport=window.visualViewport!;
    Object.defineProperty(viewport,'height',{configurable:true,get:()=>window.innerHeight-350});
    viewport.dispatchEvent(new Event('resize'));
  });
  await expect(layout).toHaveAttribute('data-keyboard-open','true');
  await expect(nav).toBeHidden();
  await page.evaluate(()=>{
    const viewport=window.visualViewport!;
    Reflect.deleteProperty(viewport,'height');
    viewport.dispatchEvent(new Event('resize'));
  });
  await expect(layout).toHaveAttribute('data-keyboard-open','false');
  await expect(nav).toBeVisible();
});
