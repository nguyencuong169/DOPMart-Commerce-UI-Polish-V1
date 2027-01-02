import { test, expect } from '@playwright/test';
import { mockVisualApi, product } from './visualFixture';

test.beforeEach(({ page }) => mockVisualApi(page));

// The compact standard header and dock now use one F surface.
async function expectStandardHeader(page: import('@playwright/test').Page){
  const header=page.locator('.commerce-header');
  const mobile=(page.viewportSize()?.width??1440)<768;
  // The approved split dock's wrapper is transparent; the separate cart
  // carries the same solid navigation accent as the standard masthead.
  const color=mobile?await page.locator('.mobile-bnav .bnav-item--cart').evaluate(el=>getComputedStyle(el).backgroundColor):'rgb(255, 255, 255)';
  await expect(header).toHaveCSS('background-color',color);
  await expect(header).toHaveCSS('backdrop-filter',mobile?'none':/blur/);
}

test('homepage has one category navigation and a campaign-colored masthead that becomes sticky on scroll', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const layout = page.locator('.storefront-layout');
  const header = page.locator('.commerce-header');
  await expect(page.locator('.top-strip')).toHaveCount(0);
  const hero = page.locator('#hero-section');
  await expect(header).toHaveCount(1);
  await expect(page.locator('.commerce-discovery, .commerce-menu')).toHaveCount(0);
  await expect(page.locator('#categories-bar')).toBeVisible();
  const colors: string[] = [];
  for (const [index, theme] of ['brand', 'break', 'value'].entries()) {
    if(await hero.locator('.campaign-tab').nth(index).isVisible()) await hero.locator('.campaign-tab').nth(index).click();
    else if(index) await hero.getByRole('button',{name:'Slide sau',exact:true}).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(layout).toHaveAttribute('data-home-theme', theme);
    await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
    await expect(header).toBeVisible();
    await expect(layout).toHaveAttribute('data-surface-ready', 'true');
    const surface = page.locator('.campaign-surface');
    await expect(surface).toHaveCount(1);
    const background = await surface.evaluate(el => getComputedStyle(el).backgroundImage);
    // Each slide has its own product-led surface and lighting.
    const light = await surface.locator('.campaign-surface-glow').evaluate(el => getComputedStyle(el).backgroundImage);
    colors.push(background);
    expect(light).toContain('radial-gradient');
    expect(background).toContain('linear-gradient');
    await expect(surface).toHaveCSS('z-index','0');
    await expect(page.locator('.storefront-content')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    for (const el of [header, hero.locator('.campaign-banner')]) {
      await expect(el).toHaveCSS('background-image', 'none');
      await expect(el).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    await expect(header).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
    await expect(header).toHaveCSS('box-shadow', 'none');
    await expect(header).toHaveCSS('backdrop-filter', 'none');
    // ResizeObserver updates the shared surface after slide geometry changes.
    // Measure all boxes in the same rendered frame and retain the 1px oracle.
    await expect.poll(()=>page.evaluate(()=>{
      const rect=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
      const surface=rect('.campaign-surface'), hero=rect('#hero-section'), masthead=rect('.commerce-header');
      const stageGlow=rect('#hero-section .campaign-glow'), sharedGlow=rect('.campaign-surface-glow');
      return Math.max(Math.abs(surface.top-masthead.top),Math.abs(surface.bottom-hero.bottom),
        Math.abs(hero.top-masthead.bottom),...(['x','y','width','height'] as const).map(key=>Math.abs(sharedGlow[key]-stageGlow[key])));
    })).toBeLessThanOrEqual(1);
  }
  expect(new Set(colors).size).toBe(3);
  const rail=hero.locator('.campaign-navigation-v1');
  await expect(rail.locator('.campaign-tab')).toHaveCount(3);
  await expect(rail.locator('.campaign-tab[aria-pressed="true"]')).toHaveCount(1);
  const chapters=await rail.locator('.campaign-chapters').boundingBox();
  const arrows=await rail.locator('.campaign-controls').boundingBox();
  expect(chapters!.x+chapters!.width).toBeLessThanOrEqual(arrows!.x+1);
  for (const button of await rail.locator('button').all()) {
    const rect=await button.boundingBox();
    expect(rect!.width).toBeGreaterThanOrEqual(44);
    expect(rect!.height).toBeGreaterThanOrEqual(44);
  }
  await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  await expectStandardHeader(page);
  await expect.poll(async () => Math.abs((await header.boundingBox())!.y)).toBeLessThanOrEqual(1);
  await expect(page.locator('.top-strip')).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
  const search = header.getByRole('searchbox', { name: 'Tìm sản phẩm' });
  if (!(await search.isVisible())) await header.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' }).click();
  await search.fill('Coca');
  const submit = header.getByRole('button', { name: 'Tìm', exact: true });
  if (await submit.isVisible()) await submit.click();
  else await search.press('Enter');
  await expect(page).toHaveURL(/products\?q=Coca/);
  await expect(layout).not.toHaveAttribute('data-home-theme', /.+/);
  await expect(page.locator('.campaign-surface')).toHaveCount(0);
  await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  await expectStandardHeader(page);
});

test('catalog exposes one category control and one filter dialog at each width', async ({ page }) => {
  await page.goto('/products?category=drinks');
  await expect(page.getByRole('heading', { level: 1, name: 'Đồ uống' })).toBeVisible();
  const tools = page.locator('.v1-catalog-tools');
  const tabs = tools.getByRole('group', { name: 'Danh mục sản phẩm' });
  const panel = page.getByRole('dialog', { name: 'Bộ lọc' });
  await expect(panel).toBeHidden();
  await tools.getByRole('button', { name: 'Bộ lọc', exact:true }).click();
  await panel.getByRole('button', { name: /^Khoảng giá:/ }).click();
  await panel.getByRole('option', { name: /15\.000/ }).click();
  await expect(page).toHaveURL(/maxPrice=15000/);
  await panel.getByRole('button', { name: 'Xóa bộ lọc', exact:true }).click();
  await expect(page).toHaveURL(/category=drinks$/);
  await panel.getByRole('button', { name: 'Đóng bộ lọc' }).click();
  if (await tabs.isVisible()) {
    await expect(tabs.getByRole('button', { name:'Đồ uống' })).toHaveAttribute('aria-pressed','true');
    await tabs.getByRole('button', { name:'Snack',exact:true }).click();
  } else {
    await tools.getByRole('button', { name:'Danh mục: Đồ uống' }).click();
    await tools.getByRole('option', { name:'Snack',exact:true }).click();
  }
  await expect(page).toHaveURL(/category=snacks/);
});

for (const width of [960, 1024, 1280, 1440, 1920]) {
  test('V1 SaaS navigation retains direct and community destinations at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?ui=v1');
    const header = page.locator('header.commerce-header');
    const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
    const community = nav.getByRole('button', { name: 'Cộng đồng', exact: true });
    const links = nav.locator('#storefront-community-links');
    await expect(nav).toBeVisible();
    await expect(header.getByRole('button', { name: 'Mở menu' })).toBeHidden();
    for (const label of ['Sản phẩm', 'Combo', 'Ưu đãi']) await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
    await expect(community).toBeVisible();
    await expect(links).toBeHidden();
    await community.click();
    await expect(links).toBeVisible();
    await expect(links.getByRole('link', {name:/Đặt hàng nhóm/})).toHaveAttribute('href','/cart#cart-group-order');
    await expect(links.getByRole('link', {name:/Gian hàng liên kết/})).toHaveAttribute('href','/partner-stores');
    await expect(links.getByRole('link', {name:/Rao vặt/})).toHaveAttribute('href','/rao-vat');
    await page.keyboard.press('Escape');
    await expect(links).toBeHidden();
    await expect(community).toBeFocused();
    expect(await header.evaluate(el => {
      const bounds=el.getBoundingClientRect();
      const children=[...el.querySelector('.header-inner')!.children].map(c=>c.getBoundingClientRect()).filter(c=>c.width>0&&c.height>0);
      return children.every((c,i)=>c.left>=bounds.left-1&&c.right<=bounds.right+1&&c.top>=bounds.top-1&&c.bottom<=bounds.bottom+1&&(!i||c.left>=children[i-1].right-1));
    })).toBe(true);
    await nav.getByRole('link', {name:'Sản phẩm',exact:true}).click();
    await expect(page).toHaveURL(/\/products(?:\?.*)?$/);
    await expect(nav.getByRole('link', {name:'Sản phẩm',exact:true})).toHaveAttribute('aria-current','page');
    await nav.getByRole('link', {name:'Combo',exact:true}).click();
    await expect(page).toHaveURL(/category=combo/);
    await expect(nav.getByRole('link', {name:'Combo',exact:true})).toHaveAttribute('aria-current','page');
    await nav.getByRole('link', {name:'Ưu đãi',exact:true}).click();
    await expect(page).toHaveURL(/\/deals/);
    await community.click();
    await links.getByRole('link',{name:/Gian hàng liên kết/}).click();
    await expect(page).toHaveURL(/\/partner-stores/);
    await expect(links).toBeHidden();
    await community.click();
    await links.getByRole('link',{name:/Rao vặt/}).click();
    await expect(page).toHaveURL(/\/rao-vat/);
    await community.click();
    await links.getByRole('link',{name:/Đặt hàng nhóm/}).click();
    await expect(page).toHaveURL(/\/cart#cart-group-order/);
    await header.getByRole('link',{name:'DOP Mart — Trang chủ'}).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('footer#about-dop')).toBeAttached();
  });
}

for (const width of [390, 768, 959]) {
  test('compact header uses hamburger only at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.commerce-primary-nav')).toBeHidden();
    await expect(page.locator('.commerce-header').getByRole('button', { name: 'Mở menu' })).toBeVisible();
  });
}

for (const width of [320, 390, 1440]) {
  test(`sapphire hero retains white navigation on a continuous stage at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/?ui=v1');
    const layout=page.locator('.storefront-layout');
    const header=page.locator('.commerce-header');
    const hero=page.locator('#hero-section');
    const rail=hero.locator('.campaign-navigation-v1');
    await hero.locator('.campaign-tab').nth(2).click();
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await expect(layout).toHaveAttribute('data-home-theme','value');
    await expect(header).toHaveCSS('color','rgb(255, 255, 255)');
    await expect(header).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(page.locator('.top-strip')).toHaveCount(0);
    for (const control of await rail.locator('button, .campaign-chapter-number').all()) {
      await expect(control).toHaveCSS('color','rgb(255, 255, 255)');
    }
    if(width>=960) {
      for(const link of await header.locator('.commerce-primary-nav a:visible, .commerce-primary-nav .saas-community-button:visible').all())
        await expect(link).toHaveCSS('color','rgb(255, 255, 255)');
      const community=header.locator('.saas-community-button');
      await community.hover();
      await expect(community).toHaveCSS('color','rgb(255, 255, 255)');
      await community.click();
      await expect(community).toHaveCSS('color','rgb(255, 255, 255)');
      await expect(page.locator('#storefront-community-links')).toBeVisible();
      await community.click();
    } else {
      await expect(header.locator('.mobile-menu-btn')).toHaveCSS('color','rgb(255, 255, 255)');
    }
    const surface=page.locator('.campaign-surface');
    await expect(surface).toHaveCSS('--campaign-top-shade','transparent');
    await expect(rail).toHaveCSS('--campaign-navigation-ground','');
    await expect(surface).toHaveCSS('background-color','rgb(32, 72, 128)');
    await expect(hero.locator('.campaign-title-primary')).toHaveCSS('color','rgb(255, 255, 255)');
    await expect(hero.locator('.campaign-description')).toHaveCSS('color','rgb(255, 255, 255)');
    await page.evaluate(()=>window.scrollTo({top:500,behavior:'instant'}));
    await expect(layout).toHaveAttribute('data-header-mode','standard');
    await expectStandardHeader(page);
  });
}


// Measure the composited stage rather than just the two palette swatches: the
// light rays are painted behind the small navigation labels at some widths.
for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`V1 hero keeps campaign text readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/?ui=v1');
    const hero=page.locator('#hero-section'), layout=page.locator('.storefront-layout');
    for (const [index, theme] of [[0,'brand'],[1,'break'],[2,'value']] as const) {
      await hero.locator('.campaign-tab').nth(index).click();
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await expect(layout).toHaveAttribute('data-home-theme',theme);
      await expect(layout).toHaveAttribute('data-surface-ready','true');
      await expect(page.locator('.commerce-header')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await page.mouse.move(width-1,899);
      await page.evaluate(()=>document.fonts.ready);
      // Solid accent pairs must be readable too, not only white navigation.
      const accents=await page.evaluate(()=>{
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        const ctx=canvas.getContext('2d')!;
        function rgba(color:string) {
          ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
          return Array.from(ctx.getImageData(0,0,1,1).data);
        }
        function luminance(c:number[]) {
          const l=c.slice(0,3).map(n=>n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4);
          return .2126*l[0]+.7152*l[1]+.0722*l[2];
        }
        return ['.campaign-eyebrow','.campaign-accent','.campaign-cta','.campaign-philosophy-highlight'].map(selector=>{
          const element=document.querySelector('#hero-section '+selector)!;
          const css=getComputedStyle(element),fg=rgba(css.color),bg=rgba(css.backgroundColor);
          const a=luminance(fg),b=luminance(bg);
          return {selector,opaque:bg[3]===255&&fg[3]===255,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
        });
      });
      for(const pair of accents) {
        expect(pair.opaque,`${theme} ${pair.selector}: solid color pair`).toBe(true);
        expect(pair.ratio,`${theme} ${pair.selector}`).toBeGreaterThanOrEqual(4.5);
      }
      const boxes=await page.evaluate(()=>{
        const selectors=['.commerce-header .brand-mart',
          '.commerce-primary-nav > a','.saas-community-button','.mobile-menu-btn','.mobile-search-toggle', '#hdr-cart-btn svg', '#hdr-group-cart-btn svg', '.commerce-notification-trigger svg',
          '.campaign-tab .campaign-chapter-number','.campaign-tab .campaign-chapter-name',
          '.campaign-controls svg','.campaign-title-primary','.campaign-description','.campaign-note'];
        return selectors.flatMap(selector=>Array.from(document.querySelectorAll<HTMLElement>(selector))
          .flatMap(el=>{
            const rect=el.getBoundingClientRect(), style=getComputedStyle(el);
            if(style.color!=='rgb(255, 255, 255)'||style.visibility!=='visible'||rect.width<=0||rect.height<=0)return [];
            const x=Math.max(0,Math.ceil(rect.left)),y=Math.max(0,Math.ceil(rect.top));
            const right=Math.min(innerWidth,Math.floor(rect.right)),bottom=Math.min(innerHeight,Math.floor(rect.bottom));
            return right>x&&bottom>y?[{selector,x,y,width:right-x,height:bottom-y}]:[];
          }));
      });
      expect(boxes.length).toBeGreaterThan(6);
      // Hide glyphs, not their layout or the rail's translucent background.
      const style=await page.addStyleTag({content:'.commerce-header,.campaign-navigation-v1 button,.campaign-title-primary,.campaign-description,.campaign-note{visibility:hidden!important;}'});
      try {
        const png=(await page.screenshot({scale:'css',animations:'disabled'})).toString('base64');
        const minimum=await page.evaluate(async ({png,boxes})=>{
          const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
          const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
          const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
          const linear=Array.from({length:256},(_,n)=>n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4);
          return boxes.map(b=>{
            const data=ctx.getImageData(b.x,b.y,b.width,b.height).data;let brightest=0;
            for(let i=0;i<data.length;i+=4)brightest=Math.max(brightest,.2126*linear[data[i]]+.7152*linear[data[i+1]]+.0722*linear[data[i+2]]);
            return {selector:b.selector,ratio:1.05/(brightest+.05)};
          }).sort((a,b)=>a.ratio-b.ratio)[0];
        },{png,boxes});
        expect(minimum.ratio,`${theme} ${width}px ${minimum.selector}`).toBeGreaterThanOrEqual(4.5);
      } finally {await style.evaluate(el=>el.parentNode?.removeChild(el));}
      await expect(hero.locator('.campaign-tab[aria-pressed="true"]')).toHaveCount(1);
      await hero.locator('.campaign-tab').nth(index).focus();
      await expect(hero.locator('.campaign-tab').nth(index)).toBeFocused();
      await expect(hero.locator('.campaign-tab').nth(index)).toHaveCSS('color','rgb(255, 255, 255)');
    }
  });
}

for (const width of [390, 1440]) {
  test(`homepage masthead remains transparent throughout real slide motion at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height:900});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('/?ui=v1');
    const layout=page.locator('.storefront-layout');
    const header=page.locator('.commerce-header');
    await expect(layout).toHaveAttribute('data-surface-ready','true');
    await expect(layout).toHaveAttribute('data-home-theme','brand');
    await expect.poll(()=>page.locator('.campaign-pack').evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
    // Stop autoplay, not manual transitions, so the sampled theme belongs to
    // the selected slide even on a congested runner.
    await page.locator('#hero-section').getByRole('button',{name:'Tạm dừng tự động',exact:true}).click();
    await expect(page.locator('#hero-section')).toHaveAttribute('data-motion-paused','true');
    await page.waitForTimeout(1400);
    for (const [index, theme] of [[1,'break'],[2,'value'],[0,'brand']] as const) {
      // Observe same-frame header transparency and actual GSAP-painted copy
      // and pack, re-querying the keyed elements after Vue swaps the slide.
      const frames=await page.evaluate(async ({index})=>{
        const layout=document.querySelector<HTMLElement>('.storefront-layout')!;
        const header=document.querySelector<HTMLElement>('.commerce-header')!;
        const surface=document.querySelector<HTMLElement>('.campaign-surface')!;
        const tab=document.querySelectorAll<HTMLButtonElement>('.campaign-tab')[index];
        const next=document.querySelector<HTMLButtonElement>('button[aria-label="Slide sau"]');
        const target=tab?.getClientRects().length?tab:next;
        if(!target)throw new Error('No visible slide control');
        const samples:{theme:string|undefined;transparent:boolean;copy:string;pack:string}[]=[];
        const start=performance.now();
        target.click();
        while(performance.now()-start<1400 || (samples.length<6 && performance.now()-start<3000)){
          await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
          const h=getComputedStyle(header);
          const sr=surface.getBoundingClientRect(),hr=header.getBoundingClientRect();
          const copy=getComputedStyle(document.querySelector('.campaign-title')!);
          const pack=getComputedStyle(document.querySelector('.campaign-pack')!);
          samples.push({theme:layout.dataset.homeTheme,
            transparent:layout.dataset.headerMode==='campaign' &&
              h.backgroundColor==='rgba(0, 0, 0, 0)' && h.backgroundImage==='none' &&
              h.backdropFilter==='none' && h.boxShadow==='none' &&
              sr.top<=hr.top+1 && sr.bottom>=hr.bottom-1,
            copy:copy.transform+'|'+copy.opacity,pack:pack.transform+'|'+pack.opacity});
        }
        return samples;
      },{index});
      expect(frames.length).toBeGreaterThan(3);
      const incoming=frames.filter(frame=>frame.theme===theme);
      expect(incoming.length).toBeGreaterThan(2);
      expect(new Set(incoming.map(frame=>frame.copy)).size).toBeGreaterThan(1);
      expect(new Set(incoming.map(frame=>frame.pack)).size).toBeGreaterThan(1);
      expect(frames.filter(frame=>!frame.transparent)).toEqual([]);
      await expect(layout).toHaveAttribute('data-home-theme',theme);
    }
    await page.evaluate(()=>window.scrollTo({top:500,behavior:'instant'}));
    await expect(layout).toHaveAttribute('data-header-mode','standard');
    await expectStandardHeader(page);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await expect(layout).toHaveAttribute('data-header-mode','campaign');
    await expect(header).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(header).toHaveCSS('backdrop-filter','none');
  });
}


// V1 mobile hero uses one compact copy row and a larger, unoccluded
// campaign stage; the navigation/CTA remain finger-sized and semantic.
for (const viewport of [{width:320,height:568},{width:390,height:640},{width:390,height:844},{width:430,height:932}]) {
  test(`mobile V1 premium hero prioritizes artwork at ${viewport.width}x${viewport.height}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/?ui=v1');
    const hero=page.locator('#hero-section');
    for(const index of [0,1,2]) {
      await hero.locator('.campaign-tab').nth(index).click();
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await expect(hero.locator('.campaign-description')).toBeHidden();
      await expect(hero.locator('.campaign-cta-desktop-label')).toBeHidden();
      await expect(hero.locator('.campaign-cta-mobile-label')).toBeVisible();
      await expect(hero.locator('.campaign-cta')).toHaveAccessibleName(['Chọn món','Khám phá đồ uống','Khám phá mì ly'][index]);
      const layout=await hero.evaluate(el=>{
        const rect=(name:string)=>el.querySelector(name)!.getBoundingClientRect(),
          art=rect('.campaign-art'),pack=rect('.campaign-pack'),cta=rect('.campaign-cta'),
          title=rect('.campaign-title'),accent=rect('.campaign-accent'),copy=rect('.campaign-copy'),
          rail=rect('.campaign-navigation-v1');
        return {font:parseFloat(getComputedStyle(el.querySelector('.campaign-title')!).fontSize),
          artHeight:art.height,packWidth:pack.width,packLeft:pack.left,packRight:pack.right,
          accentRight:accent.right,titleRight:title.right,ctaLeft:cta.left,ctaWidth:cta.width,ctaHeight:cta.height,
          copyBottom:copy.bottom,artTop:art.top,artBottom:art.bottom,railTop:rail.top,
          overflow:document.documentElement.scrollWidth>innerWidth};
      });
      expect(layout.font).toBeLessThanOrEqual(32);
      expect(layout.artHeight).toBeGreaterThanOrEqual(viewport.width*.60);
      expect(layout.packWidth).toBeGreaterThanOrEqual(viewport.width*.82);
      expect(layout.packLeft).toBeGreaterThanOrEqual(0);
      expect(layout.packRight).toBeLessThanOrEqual(viewport.width);
      expect(Math.max(layout.titleRight,layout.accentRight)).toBeLessThanOrEqual(layout.ctaLeft-4);
      expect(layout.ctaWidth).toBeGreaterThanOrEqual(44);
      expect(layout.ctaHeight).toBeGreaterThanOrEqual(44);
      expect(layout.copyBottom).toBeLessThanOrEqual(layout.artTop+1);
      expect(layout.artBottom).toBeLessThanOrEqual(layout.railTop);
      expect(layout.overflow).toBe(false);
    }
  });
}

for (const viewport of [{width:320,height:568},{width:390,height:640}]) {
  test(`short V1 hero rail and first catalog tile at ${viewport.width}x${viewport.height}`, async ({page})=>{
    await page.setViewportSize(viewport);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/?ui=v1');
    const hero=page.locator('#hero-section');
    const first=page.locator('#categories-bar .cat-card').first();
    await expect(first).toBeVisible();
    for(const i of [0,1,2]){
      await hero.locator('.campaign-tab').nth(i).click();
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      const layout=await hero.evaluate(el=>{
        const rect=(selector:string)=>el.querySelector(selector)!.getBoundingClientRect();
        const rail=rect('.campaign-navigation-v1');
        return {bottom:rail.bottom,art:rect('.campaign-art').bottom,copy:rect('.campaign-copy').bottom,
          overflow:document.documentElement.scrollWidth>innerWidth,
          targets:[...el.querySelectorAll('.campaign-navigation-v1 button')].every(button=>{
            const b=button.getBoundingClientRect();return b.width>=44&&b.height>=44;
          })};
      });
      expect(layout.art).toBeLessThanOrEqual(layout.bottom-48);
      expect(layout.copy).toBeLessThanOrEqual(layout.bottom-48);
      expect(layout.overflow).toBe(false);
      expect(layout.targets).toBe(true);
      // A very short phone can require a small scroll rather than shrinking
      // the approved premium art or touch controls to illegible sizes.
      await page.evaluate(()=>window.scrollTo({top:100,behavior:'instant'}));
      await expect.poll(()=>first.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const nav=document.querySelector('.mobile-bnav')!.getBoundingClientRect();
        const y=Math.min(r.bottom,nav.top)-Math.min(12,r.height/2);
        return y>=r.top&&document.elementFromPoint(r.left+r.width/2,y)?.closest('.cat-card')===el;
      })).toBe(true);
    }
    await first.click();
    await expect(page).toHaveURL(/\/products(?:\?.*)?$/);
  });
}


test('V1 Catalog shortcuts fit responsive heading rows, reach live sections and retain every category', async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json:[product, {
    ...product, id:'combo:visual', name:'Combo kiểm thử', category:'combo', units:[],
    comboItems:[{productId:product.id,qty:2}],
  }]}));
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width,height:width===320?568:844});
    await page.goto('/');
    const catalog=page.locator('#categories-bar');
    const heading=catalog.locator('.section-heading');
    const mood=catalog.getByRole('link',{name:/Mood ·/});
    const combo=catalog.getByRole('link',{name:/Combo ·/});
    const all=catalog.getByRole('button',{name:'Xem tất cả · DOP Catalog'});
    await expect(mood).toHaveAttribute('href','#home-mood');
    await expect(all).toBeVisible();
    if(width<768) await expect(combo).toHaveAttribute('href','#combo-shelf');
    else await expect(combo).toBeHidden();
    const geometry=await catalog.locator('.section-head').evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      const controls=[...el.querySelectorAll<HTMLAnchorElement|HTMLButtonElement>('a,button')].filter(control=>control.getClientRects().length>0);
      const boxes=[el.querySelector('h2')!.getBoundingClientRect(),...controls.map(control=>control.getBoundingClientRect())];
      const title=boxes[0]!, primary=boxes.at(-1)!, shortcuts=boxes.slice(1,-1);
      const noOverlap=boxes.every((b,i)=>boxes.slice(0,i).every(a=>b.left>=a.right-1||a.left>=b.right-1||b.top>=a.bottom-1||a.top>=b.bottom-1));
      const sameRow=(a:DOMRect,b:DOMRect)=>a.top<b.bottom&&a.bottom>b.top;
      return {fit:boxes.every(b=>b.left>=bounds.left-1&&b.right<=bounds.right+1&&b.top>=bounds.top-1&&b.bottom<=bounds.bottom+1)&&noOverlap&&el.querySelector('h2')!.scrollWidth<=el.querySelector('h2')!.clientWidth,
        targets:controls.map(control=>({label:control.textContent?.trim(),width:control.getBoundingClientRect().width,height:control.getBoundingClientRect().height})),
        oneLine:boxes.every(b=>sameRow(b,title)),
        compactRows:sameRow(primary,title)&&primary.left>=title.right-1&&shortcuts.every(b=>b.top>=Math.max(title.bottom,primary.bottom)-1&&sameRow(b,shortcuts[0]!))};
    });
    expect(geometry.fit && (width<360?geometry.compactRows:geometry.oneLine),JSON.stringify(geometry)).toBe(true);
    for(const control of geometry.targets){
      expect(control.width, JSON.stringify(control)).toBeGreaterThanOrEqual(44);
      expect(control.height,JSON.stringify(control)).toBeGreaterThanOrEqual(44);
    }
    await expect(heading).toHaveText('DOP Catalog');
    await expect(catalog.locator('.cat-card')).toHaveCount(2);
    await mood.click();
    await expect(page.locator('#home-mood-heading')).toBeFocused();
    const visibleBelowHeader=async (selector:string)=>page.locator(selector).evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.commerce-header')!.getBoundingClientRect().bottom-1);
    await expect.poll(()=>visibleBelowHeader('#home-mood-heading')).toBe(true);
    if(width<768){
      await combo.click();
      await expect(page.locator('#combo-heading')).toBeFocused();
      await expect.poll(()=>visibleBelowHeader('#combo-heading')).toBe(true);
    }
    await all.click();
    await expect(page).toHaveURL(/\/products(?:\?.*)?$/);
  }
});

test('V1 missing home shelves do not lead to dead Catalog shortcuts', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route('**/api/products',route=>route.fulfill({json:[]}));
  await page.goto('/');
  const catalog=page.locator('#categories-bar');
  const combo=catalog.getByRole('link',{name:/Combo ·/});
  await expect(page.locator('#home-mood,#combo-shelf')).toHaveCount(0);
  await expect(catalog.getByRole('link',{name:/Mood ·/})).toHaveCount(0);
  await expect(combo).toHaveAttribute('href','/products?category=combo');
  await combo.click();
  await expect(page).toHaveURL(/\/products\?category=combo$/);
});

test('V1 voucher banner keeps purchase policy and a content-sized mobile CTA', async ({page})=>{
  await page.route('**/api/promotions',route=>route.fulfill({json:[{code:'OFFICE10',kind:'percent',value:10,minimum:50000}]}));
  for(const width of [320,390,768]){
    await page.setViewportSize({width,height:844});
    await page.goto('/');
    const band=page.locator('#home-voucher-break'), cta=band.getByRole('link',{name:'Kho mã ưu đãi'});
    await expect(cta).toHaveAttribute('href','/deals#deals-vouchers');
    await expect(band).toContainText('Mỗi đơn 1 mã DOP, không giảm trên combo hoặc món đã giảm.');
    const bounds=(await cta.boundingBox())!, inner=(await band.locator('.reward-stage').boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.width).toBeLessThan(inner.width*.8);
  }
});
