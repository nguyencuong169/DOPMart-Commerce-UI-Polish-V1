import { expect, test } from '@playwright/test';

const missing='/missing/'+ 'ABC0123456789'.repeat(40)+'/%3Cscript%3E';
const placeholder='Tên món, thương hiệu';
for (const width of [320,390,1440]) {
  test(`V1 long missing URL preserves recovery controls and can expand safely at ${width}px`, async ({page})=>{
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.setViewportSize({width,height:844});
    await page.goto(missing+'?ui=v1&private=qa-query-not-for-display');
    const main=page.locator('#not-found-view');
    const path=main.locator('.v1-not-found-path');
    const toggle=main.getByRole('button',{name:'Xem đường dẫn đầy đủ'});
    await expect(main.getByRole('heading',{name:'Không tìm thấy trang này'})).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    expect((await path.innerText()).length).toBeLessThanOrEqual(80);
    await expect(main.getByLabel('Tìm nhanh sản phẩm')).toHaveAttribute('placeholder',placeholder);
    const inputBox=await main.getByLabel('Tìm nhanh sản phẩm').boundingBox();
    const toggleBox=await toggle.boundingBox();
    expect(Math.abs(inputBox!.x-toggleBox!.x)).toBeLessThanOrEqual(1);
    const home=main.getByRole('link',{name:'Về trang chủ'}),catalog=main.getByRole('link',{name:'Tất cả sản phẩm'});
    for(const control of [home,catalog]) {
      const box=await control.boundingBox();expect(box).not.toBeNull();
      expect(box!.y+box!.height).toBeLessThanOrEqual(width<768?770:844);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await toggle.focus();await page.keyboard.press('Enter');
    await expect(main.getByRole('button',{name:'Thu gọn đường dẫn'})).toHaveAttribute('aria-expanded','true');
    await expect(path).toHaveText(missing);
    await expect(main).not.toContainText('qa-query-not-for-display');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.keyboard.press('Enter');await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await main.getByLabel('Tìm nhanh sản phẩm').fill('  Red Bull 250ml  ');
    await main.getByRole('button',{name:'Tìm món',exact:true}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('q')==='Red Bull 250ml');
    await page.goBack();await expect(toggle).toHaveAttribute('aria-expanded','false');
  });
}

const designs = ['ai-snack-finder','smart-recovery','missing-snack','lac-quay'] as const;
for (const theme of designs) for (const width of [320,390,1440]) {
  test(`V1 404 configured ${theme} recovers at ${width}px`, async ({page})=>{
    await page.route('**/api/**', route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings', route=>route.fulfill({json:{notFoundDesign:theme}}));
    await page.setViewportSize({width,height:width===320?640:width===390?844:900});
    await page.goto('/missing/snack?ui=v1');
    const main=page.locator('#not-found-view');
    await expect(main.locator('.v1-not-found-card')).toHaveAttribute('data-404-design',theme);
    await expect(main.getByRole('heading',{name:'Không tìm thấy trang này'})).toBeVisible();
    const art=main.locator('img');
    await expect.poll(()=>art.evaluate((img:HTMLImageElement)=>img.complete && img.naturalWidth>0)).toBe(true);
    for (const button of [main.getByRole('button',{name:'Tìm món'}),main.getByRole('link',{name:'Về trang chủ'}),main.getByRole('link',{name:'Tất cả sản phẩm'})]) {
      const box=await button.boundingBox();expect(box).not.toBeNull();expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.y+box!.height).toBeLessThanOrEqual(width===320?640:width===390?844:900);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await main.getByLabel('Tìm nhanh sản phẩm').fill('  Red Bull 250ml  ');
    await main.getByLabel('Tìm nhanh sản phẩm').press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('q')==='Red Bull 250ml');
  });
}
test('V1 404 defaults safely, then respects persisted selection and offline fallback', async ({page})=>{
  await page.route('**/api/**', route=>route.fulfill({json:[]}));
  await page.route('**/api/storefront/settings',route=>route.fulfill({json:{notFoundDesign:'invalid'}}));
  await page.goto('/missing/first?ui=v1');
  const card=page.locator('.v1-not-found-card');
  await expect(card).toHaveAttribute('data-404-design','lac-quay');
  await page.unroute('**/api/storefront/settings');
  await page.route('**/api/storefront/settings',route=>route.fulfill({json:{notFoundDesign:'missing-snack'}}));
  await page.reload();
  await expect(card).toHaveAttribute('data-404-design','missing-snack');
  await page.unroute('**/api/storefront/settings');
  await page.route('**/api/storefront/settings',route=>route.abort());
  await page.reload();
  await expect(card).toHaveAttribute('data-404-design','missing-snack');
  await page.locator('#not-found-view').getByRole('link',{name:'Về trang chủ'}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/');
});

for (const width of [390,1440]) {
  test(`V1 404 reconnect and tab return refresh one authoritative setting without losing recovery input at ${width}px`, async ({page,context})=>{
    let selected='ai-snack-finder', reads=0, invalid=false;
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings',route=>{
      reads++;
      return route.fulfill({json:{notFoundDesign:invalid?'unknown-design':selected}});
    });
    await page.goto(missing+'?ui=v1');
    const main=page.locator('#not-found-view'), card=main.locator('.v1-not-found-card');
    const input=main.getByLabel('Tìm nhanh sản phẩm');
    await expect(card).toHaveAttribute('data-404-design','ai-snack-finder');
    await input.fill('Red Bull 250ml');
    await main.getByRole('button',{name:'Xem đường dẫn đầy đủ'}).click();
    await input.focus();
    await context.setOffline(true);
    const before=reads;
    selected='lac-quay';
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForTimeout(200);
    expect(reads).toBe(before);
    await context.setOffline(false);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    await page.waitForTimeout(200);
    expect(reads).toBe(before+1);
    await expect(input).toHaveValue('Red Bull 250ml');
    await expect(input).toBeFocused();
    await expect(main.getByRole('button',{name:'Thu gọn đường dẫn'})).toHaveAttribute('aria-expanded','true');
    // Simulate returning to an already-open tab after another client changed the setting.
    selected='missing-snack'; invalid=true;
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>reads).toBe(before+2);
    await page.waitForTimeout(150);
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    expect(await page.evaluate(()=>localStorage.getItem('dopmart:v1:404-design'))).toBe('lac-quay');
    invalid=false;
    await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));});
    await expect(card).toHaveAttribute('data-404-design','missing-snack');
    expect(reads).toBe(before+3);
    await input.press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('q')==='Red Bull 250ml');
  });

  test(`V1 404 discards an interrupted stale settings read and does not duplicate focus requests at ${width}px`, async ({page,context})=>{
    let selected='lac-quay', reads=0, holdNext=false;
    let releaseOld!:()=>void;
    const oldResponse=new Promise<void>(resolve=>{releaseOld=resolve;});
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings',async route=>{
      reads++;
      const response=selected;
      if(holdNext){holdNext=false;await oldResponse;}
      await route.fulfill({json:{notFoundDesign:response}}).catch(()=>{/* The abandoned request is expected to be cancelled. */});
    });
    await page.goto('/missing/settings?ui=v1');
    const card=page.locator('.v1-not-found-card');
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    await expect.poll(()=>reads).toBe(1);
    await page.waitForTimeout(150);
    holdNext=true; selected='ai-snack-finder';
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>reads).toBe(2);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForTimeout(180);
    expect(reads).toBe(2);
    await context.setOffline(true);
    selected='smart-recovery';
    await context.setOffline(false);
    await expect(card).toHaveAttribute('data-404-design','smart-recovery');
    releaseOld();
    await page.waitForTimeout(200);
    await expect(card).toHaveAttribute('data-404-design','smart-recovery');
    expect(reads).toBe(3);
    expect(await page.evaluate(()=>localStorage.getItem('dopmart:v1:404-design'))).toBe('smart-recovery');
  });

  test(`V1 404 settings timeout retains cache, retries on focus and stops reads after leaving at ${width}px`, async ({page})=>{
    let selected='lac-quay', reads=0, holdNext=false;
    let releaseOld!:()=>void;
    const oldResponse=new Promise<void>(resolve=>{releaseOld=resolve;});
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings',async route=>{
      reads++;
      const response=selected;
      if(holdNext){holdNext=false;await oldResponse;}
      await route.fulfill({json:{notFoundDesign:response}}).catch(()=>{/* The timeout aborts this response. */});
    });
    await page.goto('/missing/timeout?ui=v1');
    const card=page.locator('.v1-not-found-card');
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    await expect.poll(()=>reads).toBe(1);
    await page.waitForTimeout(150);
    holdNext=true;selected='ai-snack-finder';
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>reads).toBe(2);
    await page.waitForTimeout(3200);
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    selected='missing-snack';
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(card).toHaveAttribute('data-404-design','missing-snack');
    releaseOld();
    await page.waitForTimeout(150);
    expect(reads).toBe(3);
    await expect(card).toHaveAttribute('data-404-design','missing-snack');
    await page.locator('#not-found-view').getByRole('link',{name:'Tất cả sản phẩm'}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/products');
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('online'));});
    await page.waitForTimeout(200);
    expect(reads).toBe(3);
  });

  test(`V1 404 theme and search state change keep the CTA foreground readable in every sampled frame at ${width}px`, async ({page})=>{
    let selected='lac-quay';
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings',route=>route.fulfill({json:{notFoundDesign:selected}}));
    await page.goto('/missing/contrast?ui=v1');
    await expect(page.locator('.v1-not-found-card')).toHaveAttribute('data-404-design','lac-quay');
    selected='ai-snack-finder';
    // CSS color() and OKLab resolve through a canvas, including token mixes.
    const result=await page.evaluate(async()=>{
      const canvas=document.createElement('canvas'), context=canvas.getContext('2d',{willReadFrequently:true})!;
      const rgb=(value:string)=>{context.clearRect(0,0,1,1);context.fillStyle=value;context.fillRect(0,0,1,1);return Array.from(context.getImageData(0,0,1,1).data).slice(0,3);};
      const light=(v:number[])=>v.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
      const samples:number[]=[];
      window.dispatchEvent(new Event('focus'));
      for(let i=0;i<60;i++) {
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        const button=document.querySelector<HTMLButtonElement>('.v1-not-found-submit')!;
        const svg=button.querySelector('svg');
        if(!svg)continue;
        if(i===40){
          const input=document.querySelector<HTMLInputElement>('#v1-not-found-input')!;
          input.value='Red Bull';input.dispatchEvent(new Event('input',{bubbles:true}));
        }
        const foreground=light(rgb(getComputedStyle(svg).stroke)), background=light(rgb(getComputedStyle(button).backgroundColor));
        samples.push((Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05));
      }
      return samples;
    });
    await expect(page.locator('.v1-not-found-card')).toHaveAttribute('data-404-design','ai-snack-finder');
    expect(result.length).toBeGreaterThan(5);
    expect(Math.min(...result)).toBeGreaterThanOrEqual(3);
    await page.locator('#v1-not-found-input').fill('Red Bull');
    await expect(page.locator('.v1-not-found-submit')).toBeEnabled();
  });
}

for (const width of [390,1440]) {
  test(`V1 404 abandons stale settings on tab and window departure at ${width}px`, async ({page})=>{
    let selected='lac-quay', reads=0, holdNext=false;
    let releaseOld:()=>void=()=>{};
    let oldResponse=Promise.resolve();
    await page.setViewportSize({width,height:844});
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings',async route=>{
      reads++;
      const response=selected;
      if(holdNext){holdNext=false;await oldResponse;}
      await route.fulfill({json:{notFoundDesign:response}}).catch(()=>{/* The departed tab's request is cancelled. */});
    });
    await page.goto('/missing/tab-change?ui=v1');
    const card=page.locator('.v1-not-found-card');
    await expect(card).toHaveAttribute('data-404-design','lac-quay');
    await expect.poll(()=>reads).toBe(1);
    await page.waitForTimeout(150);
    for (const departure of ['hidden','blur'] as const) {
      const before=reads;
      oldResponse=new Promise<void>(resolve=>{releaseOld=resolve;});
      holdNext=true;selected='ai-snack-finder';
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await expect.poll(()=>reads).toBe(before+1);
      await page.evaluate(mode=>{
        if(mode==='hidden'){
          Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
          document.dispatchEvent(new Event('visibilitychange'));
        } else window.dispatchEvent(new Event('blur'));
      },departure);
      selected=departure==='hidden'?'smart-recovery':'missing-snack';
      await page.evaluate(mode=>{
        if(mode==='hidden'){
          Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
          document.dispatchEvent(new Event('visibilitychange'));
        }
        window.dispatchEvent(new Event('focus'));
      },departure);
      await expect(card).toHaveAttribute('data-404-design',selected);
      releaseOld();
      await page.waitForTimeout(150);
      await expect(card).toHaveAttribute('data-404-design',selected);
      expect(reads).toBe(before+2);
    }
  });
}
