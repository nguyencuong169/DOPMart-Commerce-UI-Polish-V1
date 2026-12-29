import {expect,test,type Page} from '@playwright/test';

async function fixture(page:Page) {
  const writes:{path:string;body:unknown}[]=[];
  await page.route('**/api/**',async route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    if(req.method()==='POST') writes.push({path,body:req.postDataJSON()});
    let json:unknown=[];
    if(path==='/api/customer/register')json={id:'fixture-customer'};
    else if(path==='/api/customer/login')json={token:'fixture-token'};
    else if(path==='/api/commerce/profile')json={id:'fixture-customer',name:'Người dùng thử',email:'fixture@example.test',phone:null};
    else if(path==='/api/categories')json=[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'}];
    else if(path==='/api/promotions')json=[{code:'TEST10',kind:'percent',value:10,minimum:0}];
    await route.fulfill({json});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  return writes;
}

test('V1 keeps the return instructions and destination when switching to registration',async({page})=>{
  await fixture(page);
  const form=page.locator('#login-view .v1-login-card');
  const description=form.locator('.login-description');
  const geometry=()=>form.evaluate(async el=>{
    await document.fonts.ready;
    const cta=el.querySelector('.commerce-auth-submit')!.getBoundingClientRect();
    return {height:el.getBoundingClientRect().height, top:cta.top+scrollY};
  });
  for(const [redirect,intent,reason] of [
    ['/checkout','','để tiếp tục thanh toán. Giỏ hàng được giữ lại.'],
    ['/products?category=snacks','wishlist','để lưu món yêu thích, sau đó quay lại trang đang xem.'],
    ['/deals#deals-vouchers','','để lưu mã ưu đãi, sau đó quay lại mục Mã ưu đãi.'],
    ['/prepaid#nhan-the','prepaid-claim',''],
    ['/prepaid?amount=200000','prepaid-purchase',''],
  ]){
    const query=new URLSearchParams({ui:'v1',redirect});
    if(intent)query.set('intent',intent);
    await page.goto('/login?'+query);
    await expect(description).toHaveText(reason ? 'Đăng nhập '+reason : 'Sau khi đăng nhập, bạn sẽ quay lại trang thẻ trả trước.');
    const before=await geometry();
    await form.getByRole('button',{name:'Đăng ký',exact:true}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/register' && url.searchParams.get('redirect')===redirect && url.searchParams.get('intent')===(intent||null));
    await expect(description).toHaveText(reason ? 'Tạo tài khoản '+reason : 'Sau khi tạo tài khoản, bạn sẽ quay lại trang thẻ trả trước.');
    if(page.viewportSize()!.width>=768){
      const after=await geometry();
      expect(Math.abs(after.height-before.height),redirect+' form height').toBeLessThanOrEqual(2);
      expect(Math.abs(after.top-before.top),redirect+' submit position').toBeLessThanOrEqual(2);
    }
  }
});

test('V1 registration validates fields and retains a safe voucher return without saving automatically',async({page})=>{
  const writes=await fixture(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/login?ui=v1&redirect=%2Fdeals%23deals-vouchers');
  const form=page.locator('#login-view .v1-login-card');
  await expect(form).toBeVisible();
  await expect(form.locator('.v1-login-modes,.v1-mode-tab')).toHaveCount(0);
  await expect(form.locator('.register-callout-box')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(form).toContainText('lưu mã ưu đãi');
  await form.locator('#auth-pass').fill('old-password');
  await form.getByRole('button',{name:'Hiện mật khẩu'}).click();
  await form.locator('.register-callout-box').getByRole('button',{name:'Đăng ký',exact:true}).click();
  await expect(page).toHaveURL(/\/register\?/);
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/deals#deals-vouchers');
  await expect(form.locator('#auth-pass')).toHaveValue('');
  await expect(form.locator('#auth-pass')).toHaveAttribute('type','password');
  await form.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(form.locator('#auth-name-error')).toBeVisible();
  await expect(form.locator('#auth-name')).toBeFocused();
  expect(writes.filter(w=>w.path.includes('/customer/'))).toHaveLength(0);
  await form.locator('#auth-name').fill('Người dùng thử');
  await form.locator('#auth-contact').fill('fixture@example.test');
  await form.locator('#auth-pass').fill('too-short');
  await form.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(form.locator('#auth-pass-error')).toContainText('tối thiểu 12 ký tự');
  expect(writes.filter(w=>w.path.includes('/customer/'))).toHaveLength(0);
  await form.locator('#auth-pass').fill('valid-fixture-password');
  await form.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(page).toHaveURL(/\/deals#deals-vouchers$/);
  expect(writes.filter(w=>w.path.includes('/customer/')).map(w=>w.path)).toEqual(['/api/customer/register','/api/customer/login']);
  expect(writes.some(w=>w.path.includes('saved-voucher'))).toBe(false);
});

test('V1 legacy sign-up link, compact tablet form and normal-flow mobile footer retain access',async({page})=>{
  await fixture(page);
  for(const [width,height] of [[320,640],[390,844],[768,900],[960,768],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    await page.goto('/login?ui=v1&mode=register&redirect=%2Fprepaid&intent=prepaid-claim');
    const form=page.locator('#login-view .v1-login-card');
    await expect(form.getByRole('heading',{name:'Tạo tài khoản'})).toBeVisible();
    await expect(form).toContainText('quay lại trang thẻ trả trước');
    await expect(form.locator('#auth-pass')).toHaveAttribute('minlength','12');
    await expect(page.locator('header.commerce-header')).toBeVisible();
    // Shared V1 header has no decorative roof markup; the auth facade owns its artwork.
    await expect(page.locator('header .v1-awning-roof')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(width<960)await expect(page.locator('.v1-store-window-bay')).toBeHidden();
    if(width===768){const box=(await form.boundingBox())!;expect(box.y+box.height).toBeLessThan(height+8);}
    const footer=page.locator('footer#about-dop');
    await expect(footer).toHaveCSS('position','static');
    if(width<768){
      await expect(footer).toBeHidden();
      continue;
    }
    if(width<960){
      await expect(footer.locator('.v1-mobile-footer-toggle')).toBeVisible();
      await footer.locator('.v1-mobile-footer-toggle').click();
      await expect(footer.locator('#v1-mobile-footer-panel')).toBeVisible();
      await expect(footer.locator('#v1-mobile-footer-panel').getByRole('link',{name:'Giỏ hàng',exact:true})).toBeVisible();
    }
    await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
    const geometry=await page.evaluate(()=>{
      const foot=document.querySelector('footer#about-dop')!, dock=document.querySelector('.mobile-bnav')!;
      const last=Math.max(...[...foot.querySelectorAll<HTMLElement>('*')].filter(el=>!el.children.length&&el.textContent?.trim()&&el.checkVisibility({checkVisibilityCSS:true})).map(el=>el.getBoundingClientRect().bottom));
      const fixed=dock.getBoundingClientRect().height>0&&getComputedStyle(dock).position==='fixed'?dock.getBoundingClientRect().top:innerHeight;
      return {last,fixed};
    });
    expect(geometry.last).toBeLessThanOrEqual(geometry.fixed+1);
  }
});

test('V1 switch works in both footer layouts and V3 keeps its own stage, not awning styles',async({page})=>{
  await fixture(page);
  // This assertion exercises the real dual preview, which adds the switch meta.
  for(const width of [1440,768]){
    await page.setViewportSize({width,height:900});
    await page.goto('/login?ui=v1');
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');
    const footer=page.locator('footer#about-dop');
    if(width<960)await footer.locator('.v1-mobile-footer-toggle').click();
    const link=footer.getByRole('link',{name:'Chuyển sang V3',exact:true});
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v3');
    await expect(page.locator('.v2-auth-stage')).toBeVisible();
    // V1 owns the switch destination and CSS isolation, not V3's changing hero copy or animation.
    await expect(page).toHaveURL(/\/login\?ui=v3(?:&|$)/);
    await expect(page.locator('link[rel="stylesheet"][href*="/assets-v3/"]').first()).toBeAttached();
    await expect(page.locator('.v1-awning-header,.v1-footer-disclosure,.v1-login-card')).toHaveCount(0);
    await expect(page.locator('link[rel="stylesheet"][href*="/assets/"]')).toHaveCount(0);
  }
});

test('V1 desktop-only store illustration does not transfer on cold mobile auth screens',async({browser,baseURL})=>{
  for(const [width,path] of [[390,'/login'],[390,'/register'],[1440,'/login'],[1440,'/register']] as const){
    const context=await browser.newContext({baseURL,viewport:{width,height:900}});
    try{
      const page=await context.newPage();
      const requests:string[]=[];
      page.on('request',request=>{if(request.url().includes('v1-dopmart-window'))requests.push(request.url());});
      await fixture(page);
      await page.goto(path+'?ui=v1',{waitUntil:'networkidle'});
      const image=page.locator('.v1-store-window-img');
      if(width<960){
        await expect(image).toBeHidden();
        expect(requests).toHaveLength(0);
      }else{
        await expect(image).toBeVisible();
        await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
        expect(requests).toHaveLength(1);
      }
    }finally{await context.close();}
  }
});

test('V1 uses the original global header and dock; the compact footer stays dark',async({page})=>{
  await fixture(page);
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    for(const path of ['/', '/products', '/login']){
      await page.goto(path+'?ui=v1');
      await expect(page.locator('header.commerce-header')).toBeVisible();
      await expect(page.locator('.v1-awning-roof,.mobile-bnav--awning')).toHaveCount(0);
      await expect(page.locator('footer#about-dop')).toHaveClass(/v1-footer-disclosure/);
      const footer=await page.locator('footer#about-dop').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,token:getComputedStyle(el).getPropertyValue('--gray-700').trim()}));
      expect(footer.bg).not.toEqual('rgba(0, 0, 0, 0)');
      expect(footer.token).not.toEqual('');
    }
  }
});

test('V1 login and registration preserve width and desktop/tablet form and CTA geometry when switching modes',async({page})=>{
  await fixture(page);
  for(const width of [320,390,768,960,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/login?ui=v1');
    const form=page.locator('.v1-login-card');
    const size=async()=>({
      form:(await form.boundingBox())!,
      action:(await form.locator('.commerce-auth-submit').boundingBox())!,
      facade:(await page.locator('.v1-store-facade').boundingBox())!
    });
    await expect(form).toBeVisible();
    await page.evaluate(async()=>{await document.fonts.ready;});
    const first=await size();
    const checkSpacing=async()=>{
      const geometry=await form.evaluate(el=>{
        const heading=el.querySelector('.login-description')!.getBoundingClientRect();
        const field=el.querySelector('.v1-field-group')!.getBoundingClientRect();
        const last=el.querySelector('.v1-login-fields > :last-child')!.getBoundingClientRect();
        const cta=el.querySelector('.commerce-auth-submit')!.getBoundingClientRect();
        const input=el.querySelector<HTMLInputElement>('#auth-contact')!;
        return {beforeFields:field.top-heading.bottom,beforeAction:cta.top-last.bottom,inputFont:getComputedStyle(input).fontSize,ctaHeight:cta.height};
      });
      expect(geometry.beforeFields).toBeGreaterThanOrEqual(12);
      expect(geometry.beforeFields).toBeLessThanOrEqual(24);
      expect(geometry.beforeAction).toBeGreaterThanOrEqual(15); // allow one CSS pixel for fractional layout
      expect(geometry.beforeAction).toBeLessThanOrEqual(24);
      expect(geometry.ctaHeight).toBeGreaterThanOrEqual(44);
      if(width<768)expect(geometry.inputFont).toBe('16px');
    };
    await checkSpacing();
    const benefits=page.getByRole('list',{name:'Tiện ích DOP Mart'});
    if(width>=960){
      await expect(benefits).toBeVisible();
      await expect(benefits.getByRole('listitem')).toHaveCount(4);
      const bounds=await benefits.evaluate(el=>{
        const items=[...el.children].map(child=>child.getBoundingClientRect());
        const frame=document.querySelector('.v1-store-window-frame')!.getBoundingClientRect();
        const rail=el.getBoundingClientRect();
        return {gap:rail.top-frame.bottom, fits:items.every(item=>item.left>=rail.left-1&&item.right<=rail.right+1&&item.bottom<=rail.bottom+1), columns:items[0].top===items[1].top&&items[2].top===items[3].top&&items[2].top>items[0].top};
      });
      expect(bounds.fits&&bounds.columns).toBe(true);
      expect(bounds.gap).toBeGreaterThanOrEqual(12);
      expect(bounds.gap).toBeLessThanOrEqual(32);
    }else await expect(benefits).toBeHidden();
    if(width<768){
      const header=(await page.locator('.commerce-header').boundingBox())!;
      const dock=(await page.locator('.mobile-bnav').boundingBox())!;
      const upper=first.facade.y-(header.y+header.height);
      const lower=dock.y-(first.facade.y+first.facade.height);
      expect(Math.abs(upper)).toBeLessThanOrEqual(1);
      expect(lower).toBeGreaterThanOrEqual(0);
      expect(lower).toBeLessThanOrEqual(20);
    }
    await form.locator('.register-callout-box').getByRole('button',{name:'Đăng ký',exact:true}).click();
    await expect(form.getByRole('heading',{name:'Tạo tài khoản'})).toBeVisible();
    await page.evaluate(async()=>{await document.fonts.ready;});
    const second=await size();
    await checkSpacing();
    for(const k of ['form','facade','action'] as const){
      expect(Math.abs(first[k].width-second[k].width),width+' '+k+' width').toBeLessThanOrEqual(2);
      if(width>=768){
        expect(Math.abs(first[k].height-second[k].height),width+' '+k+' height').toBeLessThanOrEqual(2);
        expect(Math.abs(first[k].y-second[k].y),width+' '+k+' y').toBeLessThanOrEqual(2);
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await form.locator('.register-callout-box').getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await expect(form.getByRole('heading',{name:'Đăng nhập'})).toBeVisible();
  }
});

test('V1 register errors remain reachable with enlarged text and mode switching restores focus',async({page})=>{
  await fixture(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/register?ui=v1');
  await page.addStyleTag({content:'html {font-size: 150%} #login-view .commerce-auth-field, #login-view .purchase-note, #login-view .v1-field-error { font-size: 1.25rem !important; }'});
  const form=page.locator('.v1-login-card');
  await form.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(form.locator('#auth-name-error')).toBeVisible();
  await expect(form.locator('#auth-name')).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await form.locator('.register-callout-box').getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(form.getByRole('heading',{name:'Đăng nhập'})).toBeFocused();
});

test('V1 dark compact footer blocks switching versions during checkout on desktop and mobile',async({page})=>{
  await fixture(page);
  const product={id:'fixture-item',name:'Món QA',price:15000,unit:'Gói',category:'snacks',active:true,inventory:{quantity:12,availableQuantity:12},units:[]};
  await page.addInitScript(()=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify([{id:'fixture-item',productId:'fixture-item',qty:1,stock:12,unitPrice:15000,checked:true}])));
  await page.route('**/api/products',route=>route.fulfill({json:[product]}));
  await page.route('**/api/commerce/guest/quote',route=>route.fulfill({json:{subtotal:15000,shippingFee:0,total:15000,reviewToken:'fixture-review',items:[{productId:'fixture-item',unitId:'',quantity:1,name:'Món QA',unitPrice:15000}]}}));
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    await page.goto('/checkout?ui=v1');
    const footer=page.locator('footer#about-dop');
    if(width<768) { await expect(footer).toBeHidden(); continue; }
    if(width<960) await footer.locator('.v1-mobile-footer-toggle').click();
    const visible=footer.locator(width<960?'.v1-mobile-footer-switch':'.v1-desktop-footer-switch');
    await expect(visible).toBeVisible();
    await expect(visible).toContainText('Hoàn tất thanh toán trước khi đổi giao diện.');
    await expect(visible.getByRole('link',{name:/Chuyển sang V3/})).toHaveCount(0);
  }
});

test('V1 compact footer preserves the signed-in cart selection switch guard',async({page})=>{
  await fixture(page);
  const product={id:'fixture-signed',name:'Món QA',price:15000,unit:'Gói',category:'snacks',active:true,inventory:{quantity:12,availableQuantity:12},units:[]};
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-signed'));
  await page.route('**/api/products',route=>route.fulfill({json:[product]}));
  await page.route('**/api/commerce/cart',route=>route.fulfill({json:[{productId:product.id,quantity:1,unitPrice:15000,availableUnitStock:12,product}]}));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/cart?ui=v1');
  const footer=page.locator('footer#about-dop');
  await expect(footer.locator('.v1-desktop-footer-switch').getByRole('link',{name:'Chuyển sang V3'})).toBeVisible();
  const item=page.getByRole('checkbox',{name:/Chọn Món QA/});
  await expect(item).toBeChecked();
  await item.uncheck();
  const reason='Giỏ đang chọn một phần. Chọn lại tất cả trước khi đổi giao diện.';
  await expect(footer.locator('.v1-desktop-footer-switch')).toContainText(reason);
  await expect(footer.locator('.v1-desktop-footer-switch').getByRole('link')).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await expect(footer).toBeHidden();
  await page.setViewportSize({width:768,height:900});
  await footer.locator('.v1-mobile-footer-toggle').click();
  await expect(footer.locator('.v1-mobile-footer-switch')).toContainText(reason);
  await expect(footer.locator('.v1-mobile-footer-switch').getByRole('link')).toHaveCount(0);
  await item.check();
  await expect(footer.locator('.v1-mobile-footer-switch').getByRole('link',{name:'Chuyển sang V3'})).toBeVisible();
});

test('V1 rejected sign-in stays on form and a successful retry rejects an external redirect', async ({page}) => {
  await fixture(page);
  let loginAttempts = 0;
  let releaseLogin!:()=>void;
  const pendingLogin=new Promise<void>(resolve=>{releaseLogin=resolve;});
  await page.route('**/api/customer/login', async route => {
    loginAttempts++;
    await pendingLogin;
    return loginAttempts === 1
      ? route.fulfill({status:401, json:{message:'Invalid credentials'}})
      : route.fulfill({json:{token:'fixture-token'}});
  });
  await page.goto('/login?ui=v1&redirect=' + encodeURIComponent('https://example.invalid/private'));
  const form = page.locator('#login-view .v1-login-card');
  await form.locator('#auth-contact').fill('fixture@example.test');
  await form.locator('#auth-pass').fill('incorrect-password');
  try {
    await form.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await expect(form.getByRole('button',{name:'Đang đăng nhập…',exact:true})).toBeDisabled();
    await expect(form).toHaveAttribute('aria-busy','true');
  } finally { releaseLogin(); }
  await expect(form.getByRole('alert')).toContainText('Email hoặc mật khẩu không chính xác');
  await expect(page).toHaveURL(/\/login\?/);
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
  await form.locator('#auth-pass').fill('valid-fixture-password');
  await form.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(/\/account(?:[?#]|$)/);
  expect(loginAttempts).toBe(2);
});

test('V1 duplicate registration leaves credentials editable and never attempts implicit sign-in', async ({page}) => {
  await fixture(page);
  let registrations = 0, logins = 0;
  let releaseRegistration!:()=>void;
  const pendingRegistration=new Promise<void>(resolve=>{releaseRegistration=resolve;});
  await page.route('**/api/customer/register', async route => {
    registrations++;
    await pendingRegistration;
    return route.fulfill({status:409, json:{message:'Customer already exists'}});
  });
  await page.route('**/api/customer/login', route => {
    logins++;
    return route.fulfill({status:401, json:{}});
  });
  await page.goto('/register?ui=v1&redirect=%2Fdeals%23deals-vouchers');
  const form = page.locator('#login-view .v1-login-card');
  await expect(form.locator('.login-description')).toHaveText('Tạo tài khoản để lưu mã ưu đãi, sau đó quay lại mục Mã ưu đãi.');
  await form.locator('#auth-name').fill('Người dùng thử');
  await form.locator('#auth-contact').fill('fixture@example.test');
  await form.locator('#auth-pass').fill('valid-fixture-password');
  try {
    await form.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
    await expect(form.getByRole('button',{name:'Đang tạo tài khoản…',exact:true})).toBeDisabled();
    await expect(form).toHaveAttribute('aria-busy','true');
  } finally { releaseRegistration(); }
  await expect(form.locator('#auth-contact-error')).toContainText('Email đã được đăng ký');
  await expect(form.locator('#auth-contact')).toBeFocused();
  await expect(form.locator('#auth-contact')).toHaveAttribute('aria-invalid','true');
  await expect(form.locator('#auth-contact')).toBeEditable();
  await expect(form.locator('#auth-contact')).toHaveValue('fixture@example.test');
  expect(registrations).toBe(1);
  expect(logins).toBe(0);
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
});


test('V1 auth alert has readable contrast on the tinted error surface', async ({page}) => {
  await fixture(page);
  await page.route('**/api/customer/login', route => route.fulfill({status:401,json:{message:'invalid'}}));
  await page.route('**/api/customer/register', route => route.fulfill({status:503,json:{message:'temporarily unavailable'}}));
  for (const [path, action] of [['login','Đăng nhập'],['register','Tạo tài khoản']]) {
    await page.goto('/'+path+'?ui=v1');
    const form=page.locator('.v1-login-card');
    if(path==='register') await form.locator('#auth-name').fill('Người dùng thử');
    await form.locator('#auth-contact').fill('fixture@example.test');
    await form.locator('#auth-pass').fill('long-password-123');
    await form.getByRole('button',{name:action,exact:true}).click();
    const alert=form.locator('.commerce-auth-error');
    await expect(alert).toBeVisible();
    const contrast=await alert.evaluate(el=>{
      const css=getComputedStyle(el), canvas=document.createElement('canvas');
      canvas.width=canvas.height=1;
      const ctx=canvas.getContext('2d')!;
      const rgb=(value:string)=>{
        ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
        return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
      };
      const lum=(c:number[])=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
        .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
      const fg=lum(rgb(css.color)),bg=lum(rgb(css.backgroundColor));
      return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
    });
    expect(contrast,path+' error contrast').toBeGreaterThanOrEqual(4.5);
  }
});

test('V1 mobile auth joins header with balanced form and reachable controls at real viewport heights', async ({page}) => {
  await fixture(page);
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,900],[959,900]]) {
    await page.setViewportSize({width,height});
    for(const [path,action] of [['login','Đăng nhập'],['register','Tạo tài khoản']]){
      await page.goto('/'+path+'?ui=v1');
      const form=page.locator('.v1-login-card');
      await expect(form.getByRole('heading',{name:action})).toBeVisible();
      await page.evaluate(()=>document.fonts.ready);
      const geometry=await form.evaluate(el=>{
        const stripe=el.querySelector('.v1-login-stripe')!.getBoundingClientRect();
        const heading=el.querySelector('h1')!.getBoundingClientRect();
        const header=document.querySelector('.commerce-header')!.getBoundingClientRect();
        const fields=el.querySelector('.v1-login-fields')!.getBoundingClientRect();
        const cta=el.querySelector('.commerce-auth-submit')!.getBoundingClientRect();
        return {gap:heading.top-stripe.bottom,topGap:stripe.top-header.bottom,alignment:getComputedStyle(el).justifyContent,ctaGap:cta.top-fields.bottom,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      expect(geometry.gap,width+' '+path+' awning-to-heading gap').toBeGreaterThanOrEqual(0);
      if(width<768){
        expect(Math.abs(geometry.topGap),width+' '+path+' canopy flush to header').toBeLessThanOrEqual(1);
        expect(geometry.alignment).toBe('center');
      }
      expect(geometry.ctaGap).toBeGreaterThanOrEqual(15);
      expect(geometry.ctaGap).toBeLessThanOrEqual(24);
      expect(geometry.overflow).toBe(false);
      await form.getByRole('button',{name:action,exact:true}).scrollIntoViewIfNeeded();
      const visible=await form.evaluate(el=>{
        const cta=el.querySelector('.commerce-auth-submit')!.getBoundingClientRect();
        const dock=document.querySelector('.mobile-bnav')!;
        const dockBox=dock.getBoundingClientRect();
        return cta.top>=0 && cta.bottom<=(dockBox.height&&getComputedStyle(dock).position==='fixed'?dockBox.top:innerHeight)+1;
      });
      expect(visible,width+' '+path+' CTA reachable').toBe(true);
    }
  }
});
