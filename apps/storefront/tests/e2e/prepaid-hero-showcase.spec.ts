import {test,expect} from '@playwright/test';
const plans=[100000,200000,300000,500000,1000000].map((faceValue,i)=>({id:'plan'+faceValue,name:'Thẻ '+faceValue.toLocaleString('vi-VN')+'đ',faceValue,price:[100000,190000,280000,470000,950000][i],active:true}));
test('V1 Hero showcase: exact plan, four featured cards, flip/spotlight and protected wallet route',async({page},testInfo)=>{
  // 24 denomination/viewport combinations plus deep links in a single browser session.
  test.setTimeout(120_000);
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','gift-hero-fixture'));
  let offers=plans.map(p=>({...p})), writes=0;
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/storefront/settings'))return r.fulfill({json:{giftConcept:'hero-arena'}});
    if(path.endsWith('/prepaid/plans'))return r.fulfill({json:offers});
    if(path.endsWith('/commerce/profile'))return r.fulfill({json:{id:'gift-hero',name:'Nguyệt',email:'qa@example.test'}});
    if(path.endsWith('/commerce/prepaid'))return r.fulfill({json:{cards:[],purchases:[],entries:[]}});
    if(path.includes('/prepaid/')&&r.request().method()==='POST')writes++;
    return r.fulfill({json:[]});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/prepaid?ui=v1&plan=plan300000&for=gift');
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-gift-concept','hero-arena');
  const chips=page.locator('.prepaid-v1-hero-chips button');
  await expect(chips).toHaveCount(4);
  await expect(chips.filter({hasText:'300K'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('radio',{name:'Gửi tặng',exact:true})).toBeChecked();
  for(const width of [320,390,430,767,768,1440]){
    await page.setViewportSize({width,height:844});
    for(const amount of [200000,300000,500000,1000000]){
      const plan=offers.find(p=>p.faceValue===amount)!;
      await chips.filter({hasText:amount===1000000?'1M':amount/1000+'K'}).click();
      const active=page.locator('.prepaid-v1-hero-ticket[data-current=true]');
      await expect(active).toBeVisible();
      await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText(plan.price.toLocaleString('vi-VN')+'đ');
      expect(await active.evaluate(e=>Number(getComputedStyle(e).zIndex))).toBe(10);
      expect(await active.locator('img').evaluate((e:HTMLImageElement)=>e.complete&&e.naturalWidth>0)).toBe(true);
      await page.getByRole('button',{name:'Lật thẻ · Cách sử dụng'}).click();
      await expect(active).toHaveAttribute('data-flipped','true');
      await expect(active.locator('.prepaid-v1-hero-real')).toContainText(amount.toLocaleString('vi-VN')+'đ');
      expect(await active.locator('.prepaid-v1-hero-back').evaluate(e=>({scroll:e.scrollHeight,client:e.clientHeight})),width+'px '+amount).toEqual(expect.objectContaining({scroll:expect.any(Number),client:expect.any(Number)}));
      expect(await active.locator('.prepaid-v1-hero-back').evaluate(e=>e.scrollHeight<=e.clientHeight+2),width+'px '+amount+' back fits').toBe(true);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      await page.getByRole('button',{name:'Lật về mặt trước',exact:true}).click();
      if(amount===300000&&(width===390||width===1440))await page.screenshot({path:testInfo.outputPath('hero-'+width+'.png'),fullPage:true});
    }
  }
  await page.getByRole('button',{name:'Ví thẻ',exact:true}).click();
  await expect(page).toHaveURL(/\/account\/prepaid/);
  await expect(page.getByRole('heading',{name:'Thẻ của tôi',exact:true})).toBeVisible();
  await page.getByRole('navigation',{name:'Tác vụ thẻ trả trước'}).getByRole('button',{name:'Mua thẻ',exact:true}).click();
  await expect(page).toHaveURL(/\/prepaid(?:\?|$)/);
  await page.goto('/prepaid?ui=v1&plan=plan100000');
  await expect(chips).toHaveCount(5);
  await expect(chips.filter({hasText:'100K'})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('100.000đ');
  await page.goto('/prepaid?ui=v1&plan=retired-plan');
  await expect(page.getByRole('alert').filter({hasText:'không còn mở bán'})).toBeVisible();
  await expect(page.locator('.prepaid-v1-form button[type=submit]')).toBeDisabled();
  await chips.filter({hasText:'500K'}).click();
  await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('470.000đ');
  offers=offers.map(p=>p.faceValue===500000?{...p,price:480000}:p);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('alert').filter({hasText:'giá mua vừa thay đổi'})).toBeVisible();
  await expect(page.locator('.prepaid-v1-form button[type=submit]')).toBeDisabled();
  await chips.filter({hasText:'500K'}).click();
  await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('480.000đ');
  expect(writes).toBe(0);
});

test('V1 explicit gift plan survives guest login handoff; retired plan never substitutes',async({page})=>{
 let writes=0;
 await page.route('**/api/**',r=>{
   const path=new URL(r.request().url()).pathname;
   if(path.endsWith('/storefront/settings'))return r.fulfill({json:{giftConcept:'hero-arena'}});
    if(path.endsWith('/prepaid/plans'))return r.fulfill({json:plans});
   if(path.includes('/prepaid/')&&r.request().method()==='POST')writes++;
   return r.fulfill({json:[]});
 });
 await page.goto('/prepaid?ui=v1&plan=missing&for=gift');
 await expect(page.locator('.prepaid-v1-form button[type=submit]')).toBeDisabled();
 await page.goto('/prepaid?ui=v1&plan=plan100000&for=gift');
 await expect(page.locator('.prepaid-v1-hero-chips button[data-denomination=jade]')).toHaveAttribute('aria-pressed','true');
 await page.locator('.prepaid-v1-form button[type=submit]').click();
 await expect(page).toHaveURL(/\/login\?/);
 const redirect=new URL(page.url()).searchParams.get('redirect')!;
 expect(new URL(redirect,'http://test').searchParams.get('plan')).toBe('plan100000');
 expect(new URL(redirect,'http://test').searchParams.get('for')).toBe('gift');
 expect(writes).toBe(0);
});

test('V1 cinematic arrival exchanges one card and locks purchasing until exact plan settles',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  let offers=plans.map(p=>({...p})),writes=0;
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/storefront/settings'))return r.fulfill({json:{giftConcept:'hero-arena'}});
    if(path.endsWith('/prepaid/plans'))return r.fulfill({json:offers});
    if(path.includes('/prepaid/')&&r.request().method()==='POST')writes++;
    return r.fulfill({json:[]});
  });
  await page.goto('/prepaid?ui=v1&plan=plan300000');
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-gift-concept','hero-arena');
  const showcase=page.locator('.prepaid-v1-showcase');
  const chips=showcase.locator('.prepaid-v1-hero-chips button');
  const active=showcase.locator('.prepaid-v1-stage-ticket');
  const submit=page.locator('.prepaid-v1-form button[type=submit]');
  await expect(active).toBeVisible();
  await expect(showcase.locator('.prepaid-v1-hero-chips button[data-vacant=true]')).toHaveCount(1);
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    await expect(active).toBeVisible();
    await page.evaluate(()=>{
      interface PhaseTrace {duration:number;arrival:boolean;visibleStage:boolean;count:number;heroDuration?:number}
      const trace:PhaseTrace[]=[];
      (window as unknown as {giftTrace:PhaseTrace[]}).giftTrace=trace;
      const shown=(el:Element)=>getComputedStyle(el).visibility==='visible';
      const seen=new WeakSet<HTMLElement>();
      const ob=new MutationObserver(()=>{
        const el=document.querySelector<HTMLElement>('.prepaid-v1-hero-flight');
        if(!el||seen.has(el))return;seen.add(el);
        const a=el.getAnimations().find(m=>m.effect?.getTiming().duration===220||m.effect?.getTiming().duration===400);
        const arrival=a?.effect?.getTiming().duration===400;
        const stage=document.querySelector('.prepaid-v1-stage-ticket');
        const hero=document.querySelector('.prepaid-v1-arena-enter-active .prepaid-v1-actor-shell');
        trace.push({duration:Number(a?.effect?.getTiming().duration),arrival,visibleStage:!!stage&&shown(stage),count:document.querySelectorAll('.prepaid-v1-hero-flight').length,heroDuration:Number(hero?.getAnimations()[0]?.effect?.getTiming().duration)});
      });
      ob.observe(document.querySelector('.prepaid-v1-showcase')!,{childList:true,subtree:true});
      (window as unknown as {giftObserver:MutationObserver}).giftObserver=ob;
    });
    // Use a different plan each pass and exercise a submit dispatched during the exchange.
    const next=width===390?'200K':'500K';
    await chips.filter({hasText:next}).click();
    await expect(showcase).not.toHaveAttribute('data-phase','idle');
    await expect(submit).toBeDisabled();
    await page.locator('.prepaid-v1-form').dispatchEvent('submit');
    await expect(showcase).toHaveAttribute('data-phase','idle');
    await expect(chips.filter({hasText:next})).toHaveAttribute('aria-pressed','true');
    await expect(submit).toBeEnabled();
    await expect(showcase.locator('.prepaid-v1-hero-flight')).toHaveCount(0);
    await expect(showcase.locator('.prepaid-v1-hero-chips button[data-vacant=true]')).toHaveCount(1);
    const trace=await page.evaluate(()=>{
      const state=window as unknown as {giftObserver:MutationObserver;giftTrace:{duration:number;arrival:boolean;visibleStage:boolean;count:number;heroDuration?:number}[]};
      state.giftObserver.disconnect();return state.giftTrace;
    });
    expect(trace.map(t=>t.duration)).toEqual([220,400]);
    expect(trace.every(t=>!t.visibleStage&&t.count===1)).toBe(true);
    expect(trace[1].heroDuration).toBe(400);
    await page.getByRole('button',{name:'Lật thẻ · Cách sử dụng'}).click();
    await expect(showcase).toHaveAttribute('data-reading','true');
    const actor=showcase.locator('.prepaid-v1-actor-rim').last();
    expect(await actor.evaluate(el=>getComputedStyle(el).animationPlayState)).toContain('paused');
    await page.getByRole('button',{name:'Lật về mặt trước',exact:true}).click();
  }
  // Latest rapid choice wins; do not replay an invalidated choice after a server refresh.
  await chips.filter({hasText:'200K'}).click();
  await chips.filter({hasText:'1M'}).click();
  await expect(chips.filter({hasText:'1M'})).toHaveAttribute('aria-pressed','true');
  await expect(showcase).toHaveAttribute('data-phase','idle');
  await chips.filter({hasText:'300K'}).click();
  offers=offers.filter(p=>p.faceValue!==300000);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(chips.filter({hasText:'300K'})).toHaveCount(0);
  await expect(showcase).toHaveAttribute('data-phase','idle');
  await expect(showcase.locator('.prepaid-v1-hero-flight')).toHaveCount(0);
  expect(writes).toBe(0);
});

test('V1 showroom joins header, stage and benefits; KOL meets selector rail and spotlight motion keeps flight geometry',async({page})=>{
  await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname.endsWith('/prepaid/plans')?plans:new URL(r.request().url()).pathname.endsWith('/storefront/settings')?{giftConcept:'hero-arena'}:[]}));
  await page.setViewportSize({width:1440,height:960});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/prepaid?plan=plan300000');
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-gift-concept','hero-arena');
  const view=page.locator('#prepaid-view'),show=page.locator('.prepaid-v1-showcase');
  const active=show.locator('.prepaid-v1-stage-ticket'),float=active.locator('.prepaid-v1-spotlight-float');
  const flip=show.getByRole('button',{name:'Lật thẻ · Cách sử dụng'});
  await expect(view).toHaveAttribute('data-v1-showroom','true');
  await expect(flip.locator('.prepaid-v1-flip-label')).toHaveText('Lật thẻ · Xem cách sử dụng');
  const geometry=()=>page.evaluate(()=>{
    const rect=(sel:string)=>document.querySelector(sel)!.getBoundingClientRect().toJSON();
    return {head:rect('.prepaid-hero'),frame:rect('.prepaid-v1-task-frame'),stage:rect('.prepaid-v1-stage-ticket'),actor:rect('.prepaid-v1-actor-shell'),rail:rect('.prepaid-v1-hero-controls'),flip:rect('.prepaid-v1-flip'),benefits:rect('.prepaid-v1-benefits'),form:rect('.prepaid-v1-form'),panel:rect('.prepaid-v1-lower'),width:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  for(const width of [1440,1024,768,430,390,320]){
    await page.setViewportSize({width,height:960});
    await expect.poll(async()=>{
      const g=await geometry();return Math.abs(g.actor.bottom-g.rail.top);
    }).toBeLessThanOrEqual(8);
    const g=await geometry();
    expect(g.frame.top-g.head.bottom,width+' header-stage seam').toBeLessThanOrEqual(1);
    expect(g.stage.width/g.stage.height).toBeCloseTo(1.6,1);
    expect(g.flip.top).toBeGreaterThan(g.stage.bottom);
    expect(g.flip.bottom).toBeLessThanOrEqual(g.rail.top+1);
    expect(g.width).toBeLessThanOrEqual(g.viewport+1);
    await expect(view.locator('.prepaid-v1-benefits>div')).toHaveCount(3);
    if(width>=1024){expect(g.actor.width/g.stage.width).toBeGreaterThan(.95);expect(g.panel.left).toBeGreaterThan(g.stage.right);expect(g.benefits.top).toBeGreaterThanOrEqual(g.panel.bottom);}
  }
  await page.setViewportSize({width:1440,height:960});
  const before=await active.boundingBox();await active.hover();
  await expect.poll(()=>float.evaluate(el=>Number(getComputedStyle(el).scale))).toBeGreaterThan(1);
  const after=await active.boundingBox();expect(after).toEqual(before);
  await expect.poll(()=>float.evaluate(el=>getComputedStyle(el).animationPlayState)).toContain('paused');
  await show.locator('.prepaid-v1-hero-chips button').filter({hasText:'500K'}).click();
  await expect(show).toHaveAttribute('data-phase','idle');await expect(show.locator('.prepaid-v1-hero-flight')).toHaveCount(0);
  await expect(show.locator('.prepaid-v1-hero-chips button[data-vacant=true]')).toHaveCount(1);
  await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(()=>float.evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await flip.click();await expect(active).toHaveAttribute('data-flipped','true');
});

for(const layoutConcept of ['hero-arena','break-club']) test('V1 Gift full-bleed workspace fills the route and its benefits never overlap the stage or purchase content · '+layoutConcept,async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname.endsWith('/prepaid/plans')?plans:new URL(r.request().url()).pathname.endsWith('/storefront/settings')?{giftConcept:layoutConcept}:[]}));
  await page.goto('/prepaid?ui=v1&plan=plan200000');
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-v1-showroom','true');
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-gift-concept',layoutConcept);
  const geometry=()=>page.evaluate(()=>{
    const r=(s:string)=>document.querySelector(s)!.getBoundingClientRect().toJSON();
    const shell=document.querySelector('.prepaid-shell')!;
    return {route:r('#prepaid-view'),shell:r('.prepaid-shell'),shellBottomPadding:parseFloat(getComputedStyle(shell).paddingBottom),
      heading:r('.prepaid-hero'),frame:r('.prepaid-v1-task-frame'),workspace:r('.prepaid-workspace'),shop:r('.prepaid-shop'),form:r('.prepaid-v1-form'),
      stage:r('.prepaid-v1-showcase'),purchase:r('.prepaid-v1-lower'),benefits:r('.prepaid-v1-benefits'),
      rail:r('.prepaid-v1-hero-controls'),cta:r('.prepaid-v1-summary'),footer:r('.site-footer'),overflow:document.documentElement.scrollWidth-innerWidth};
  });
  for(const [width,height] of [[2560,1500],[1920,1200],[1440,900],[1024,768],[960,900],[768,1024],[767,900],[430,932],[390,844],[320,640]]){
    await page.setViewportSize({width,height});
    await expect.poll(async()=>Math.abs((await geometry()).frame.bottom+(await geometry()).shellBottomPadding-(await geometry()).shell.bottom)).toBeLessThanOrEqual(2);
    const g=await geometry(),at=width+'×'+height;
    expect(Math.abs(g.route.bottom-g.shell.bottom),at+' route fill').toBeLessThanOrEqual(2);
    expect(Math.abs(g.frame.top-g.heading.bottom),at+' connected header').toBeLessThanOrEqual(1);
    expect(Math.abs(g.shop.width-g.workspace.width),at+' full workspace width').toBeLessThanOrEqual(1);
    expect(Math.abs(g.form.left-g.shop.left),at+' no inner gutter').toBeLessThanOrEqual(1);
    expect(Math.abs(g.form.right-g.shop.right),at+' no inner gutter').toBeLessThanOrEqual(1);
    expect(Math.abs(g.benefits.left-g.form.left),at+' benefit strip left').toBeLessThanOrEqual(1);
    expect(Math.abs(g.benefits.right-g.form.right),at+' benefit strip right').toBeLessThanOrEqual(1);
    expect(Math.abs(g.benefits.bottom-g.form.bottom),at+' final grid row').toBeLessThanOrEqual(1);
    expect(g.benefits.top,at+' no stacking over stage').toBeGreaterThanOrEqual(g.stage.bottom-1);
    expect(g.benefits.top,at+' no stacking over form').toBeGreaterThanOrEqual(g.purchase.bottom-1);
    expect(g.overflow,at+' no horizontal scroll').toBeLessThanOrEqual(1);
    if(width>960){
      expect(Math.abs(g.stage.bottom-g.purchase.bottom),at+' equal height columns').toBeLessThanOrEqual(1);
      expect(Math.abs(g.stage.right-g.purchase.left),at+' shared divider').toBeLessThanOrEqual(1);
    }
    if(width<768){
      // The normal-flow benefits remain reachable above the fixed purchase rail.
      // Crossing 768px mounts/measures the mobile dock asynchronously and
      // can enlarge the document after the first scroll. Re-scroll while it
      // settles, and require the real bottom and 1px clearance in the same frame.
      await expect.poll(()=>page.evaluate(async()=>{
        scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        const bottom=Math.abs(document.documentElement.scrollHeight-innerHeight-scrollY);
        const benefits=document.querySelector('.prepaid-v1-benefits')!.getBoundingClientRect();
        const cta=document.querySelector('.prepaid-v1-summary')!.getBoundingClientRect();
        return Math.max(bottom-2,benefits.bottom-cta.top-1);
      }),{message:at+' actual bottom and last benefit above CTA'}).toBeLessThanOrEqual(0);
    }
  }
});

test('V1 Break Club is default and follows persisted concept across refresh, without changing the selected offer or terms',async({page})=>{
  let concept: string|undefined, status=200, writes=0;
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/storefront/settings'))return r.fulfill({status,json:{giftConcept:concept}});
    if(path.endsWith('/prepaid/plans'))return r.fulfill({json:plans});
    if(path.includes('/prepaid/')&&r.request().method()==='POST')writes++;
    return r.fulfill({json:[]});
  });
  await page.goto('/prepaid?ui=v1&plan=plan300000&for=gift');
  const view=page.locator('#prepaid-view'),stage=page.locator('.prepaid-v1-stage-ticket');
  const showcase=page.locator('.prepaid-v1-showcase'),chips=showcase.locator('.prepaid-v1-hero-chips button');
  await expect(view).toHaveAttribute('data-gift-concept','break-club');
  await expect(stage.locator('.prepaid-v1-break-art')).toBeVisible();
  await expect(showcase.locator('.prepaid-v1-actor-shell')).toHaveCount(0);
  for(const width of [320,390,430,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    for(const value of ['200K','300K','500K','1M']){
      await chips.filter({hasText:value}).click();
      await expect(stage).toBeVisible();
      const geometry=await page.evaluate(()=>{
        const rect=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
        const card=rect('.prepaid-v1-stage-ticket'),fan=rect('.prepaid-v1-fan'),flip=rect('.prepaid-v1-flip'),rail=rect('.prepaid-v1-hero-controls');
        return {center:Math.abs((card.left+card.right-fan.left-fan.right)/2),seam:flip.top-card.bottom,clear:rail.top-flip.bottom,overflow:document.documentElement.scrollWidth-innerWidth}
      });
      expect(geometry.center,width+' center').toBeLessThanOrEqual(2);
      expect(geometry.seam,width+' flip').toBeGreaterThanOrEqual(0);
      expect(geometry.clear,width+' rail').toBeGreaterThanOrEqual(-1);
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      await page.getByRole('button',{name:'Lật thẻ · Cách sử dụng'}).click();
      await expect(stage).toHaveAttribute('data-flipped','true');
      expect(await stage.locator('.prepaid-v1-hero-back').evaluate(e=>e.scrollHeight<=e.clientHeight+2)).toBe(true);
      await page.getByRole('button',{name:'Lật về mặt trước',exact:true}).click();
    }
  }
  await chips.filter({hasText:'300K'}).click();
  const refresh=()=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  concept='hero-arena';await refresh();
  await expect(view).toHaveAttribute('data-gift-concept','hero-arena');
  await expect(showcase.locator('.prepaid-v1-actor-shell')).toBeVisible();
  await expect(chips.filter({hasText:'300K'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('radio',{name:'Gửi tặng',exact:true})).toBeChecked();
  await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('280.000đ');
  status=503;concept='break-club';await refresh();
  await expect(view).toHaveAttribute('data-gift-concept','hero-arena');
  await page.reload();await expect(view).toHaveAttribute('data-gift-concept','hero-arena');
  status=200;await refresh();
  await expect(view).toHaveAttribute('data-gift-concept','break-club');
  await expect(showcase.locator('.prepaid-v1-actor-shell')).toHaveCount(0);
  expect(writes).toBe(0);
});
