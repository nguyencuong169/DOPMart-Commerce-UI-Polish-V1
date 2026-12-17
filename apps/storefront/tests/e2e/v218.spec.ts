import {test,expect} from '@playwright/test';

test('shared heading and controls remain within the viewport',async({page})=>{
  await page.goto('/');
  const heading=page.locator('#featured-shelf .commerce218-section-head');
  await expect(heading.getByRole('heading',{level:2})).toBeVisible();
  await expect(heading.getByRole('button',{name:'Xem tất cả →'})).toBeVisible();
  expect(await heading.getByRole('button').evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  for(const route of ['/cart','/checkout','/account','/orders']){
    await page.goto(route);
    await expect(page.locator('.commerce218-page-heading h1')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/login');
  const password=page.locator('#auth-pass');
  const toggle=page.getByRole('button',{name:'Hiện mật khẩu'});
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  await toggle.click();
  await expect(password).toHaveAttribute('type','text');
  await expect(page.getByRole('button',{name:'Ẩn mật khẩu'})).toHaveAttribute('aria-pressed','true');
});
