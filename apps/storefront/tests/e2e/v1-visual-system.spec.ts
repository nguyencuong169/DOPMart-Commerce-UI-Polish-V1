import {expect,test,type Page,type Locator} from '@playwright/test';

const product={id:'visual-product',name:'Món ăn nhẹ kiểm thử',category:'drinks',unit:'Lon 250ml',price:12000,oldPrice:14000,active:true,brand:'DOP',inventory:{quantity:20,availableQuantity:20},units:[{id:'visual-unit',productId:'visual-product',name:'Lon 250ml',multiplier:1,price:12000,isDefault:true}]};
const profile={id:'visual-user',name:'Nguyễn Minh Anh',phone:'0900000000',email:'visual@example.test'};
const store={id:'visual-store',name:'Gian hàng kiểm thử',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true,previewProducts:[product],activeProductCount:1,inStockProductCount:1,availableProductCount:1};
async function fixture(page:Page){
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','visual-system-fixture'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',r=>{
    const p=new URL(r.request().url()).pathname;
    const data=p==='/api/products'?[product]
      :p.startsWith('/api/products/')?product
      :p==='/api/categories'?[{id:'drinks',name:'Đồ uống'}]
      :p==='/api/commerce/profile'?profile
      :p==='/api/commerce/wishlist'?[{productId:product.id}]
      :p==='/api/partner-stores'?[store]
      :p==='/api/seller'?{store,products:[product],vouchers:[]}
      :p.endsWith('/notifications')?{items:[],unreadCount:0}
      :p.endsWith('/classifieds')?{entries:[],mine:[],hiddenCount:0}
      :p.endsWith('/prepaid/plans')?[{id:'plan',name:'Thẻ 200.000đ',faceValue:200000,price:190000,active:true}]
      :p==='/api/commerce/prepaid'?{cards:[],purchases:[],entries:[]}
      :[];
    return r.fulfill({json:data});
  });
}
async function titleRole(title:Locator,size:number,weight=800){
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS('font-size',size+'px');
  await expect(title).toHaveCSS('font-weight',String(weight));
  expect(await title.evaluate(e=>getComputedStyle(e).fontFamily.includes('Be Vietnam Pro'))).toBe(true);
}
async function card(surface:Locator,inset=false){
  await expect(surface).toBeVisible();
  await expect(surface).toHaveCSS('background-color','rgb(255, 255, 255)');
  expect(await surface.evaluate((e,inset)=>{const s=getComputedStyle(e);return parseFloat(s.borderTopLeftRadius)>=15&&(inset?s.boxShadow.includes('inset'):parseFloat(s.borderTopWidth)>0)},inset)).toBe(true);
}
// Outer mobile surfaces are continuous; the card contract still applies to
// functional inner cards and to the desktop/tablet workspaces.
async function continuousSurface(surface:Locator,width:number){
  await expect(surface).toBeVisible();
  await expect(surface).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(surface).toHaveCSS('border-top-left-radius','0px');
  await expect(surface).toHaveCSS('border-left-width','0px');
  await expect.poll(async()=>{
    const b=await surface.boundingBox();
    return !!b && Math.abs(b.x)<=1 && Math.abs(b.width-width)<=1;
  }).toBe(true);
}
for(const width of [320,390,768,1440,1920]){
  test('V1 task-card and typography roles '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    await fixture(page);
    const h1=width<360?20:width<768?24:28;
    const panel=width<768?18:20;
    const enter=async(url:string)=>{await page.goto(url+(url.includes('?')?'&':'?')+'ui=v1');await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');};
    const noOverflow=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await enter('/products');
    await titleRole(page.locator('.v1-catalog-toolbar h1'),h1);
    if(width<768)await continuousSurface(page.locator('.v1-catalog-panel'),width);
    else await card(page.locator('.v1-catalog-panel'));
    await noOverflow();
    await enter('/deals');
    if(width<768)await continuousSurface(page.locator('#deals-hot-shelf > .container'),width);
    else await card(page.locator('#deals-hot-shelf > .container'));
    await noOverflow();
    await enter('/rao-vat');
    await titleRole(page.locator('.cf-masthead h1'),h1);
    await card(page.locator('.cf-main'),true);
    await noOverflow();
    await enter('/partner-stores');
    await titleRole(page.locator('.market-v1-hero h1'),h1);
    if(width<768){
      await continuousSurface(page.locator('.partner-market'),width);
      await card(page.locator('.pm1-row').first());
    }else await card(page.locator('.partner-market'));
    await noOverflow();
    await enter('/my-store');
    await titleRole(page.locator('.seller-mast h1'),h1);
    await card(page.locator('.seller-console'));
    // The default active section may differ on narrow and wide layouts.
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Sản phẩm/}).click();
    await titleRole(page.locator('.seller-product-toolbar h2'),panel);
    await noOverflow();
    await enter('/account?tab=wishlist');
    await card(page.locator('.v1-wish-listing'));
    await noOverflow();
    await enter('/account?tab=profile');
    await card(page.locator('.customer26-profile-panel'));
    const save=page.getByRole('button',{name:'Lưu thay đổi'});
    await expect(save).toHaveCSS('border-top-left-radius','10px');
    await expect(save).toHaveCSS('font-weight','700');
    await noOverflow();
    await enter('/prepaid');
    await titleRole(page.locator('.prepaid-hero h1'),h1);
    await titleRole(page.locator('#prepaid-plans-title'),panel);
    await card(page.locator('.prepaid-v1-task-frame'));
    await noOverflow();
    await enter('/product?id='+product.id);
    await titleRole(page.locator('.pdp25-info h1'),h1);
    if(width<768)await continuousSurface(page.locator('.pdp25-info'),width);
    else await card(page.locator('.pdp25-hero'));
    await noOverflow();
  });
}
