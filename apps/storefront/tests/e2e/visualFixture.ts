import { expect, type Page, type Locator } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export async function mockSnackArtwork(page:Page){
  await page.route('**/uploads/content/premium-snack-mobile.webp', route => route.fulfill({
    path: fileURLToPath(new URL('../../../api/uploads/content/premium-snack-mobile.webp', import.meta.url)),
  }));
}

export const product={id:'visual-product',name:'Món ăn nhẹ kiểm thử',category:'drinks',unit:'Lon 250ml',price:12000,oldPrice:14000,active:true,brand:'DOP',inventory:{quantity:20,availableQuantity:20},units:[{id:'visual-unit',productId:'visual-product',name:'Lon 250ml',multiplier:1,price:12000,isDefault:true}]};
const profile={id:'visual-user',name:'Nguyễn Minh Anh',phone:'0900000000',email:'visual@example.test'};
const store={id:'visual-store',name:'Gian hàng kiểm thử',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true,previewProducts:[product],activeProductCount:1,inStockProductCount:1,availableProductCount:1};
export async function mockVisualApi(page:Page){
  await mockSnackArtwork(page);
  await page.route('**/api/**',r=>{
    const p=new URL(r.request().url()).pathname;
    const data=p==='/api/products'?[product]
      :p.startsWith('/api/products/')?product
      :p==='/api/categories'?[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]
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

// Compare rendered colors rather than CSS strings: Chromium may serialize
// color-mix() as color(srgb ...), while a legacy rule returns rgb(...).
export async function semanticColor(control:Locator, property:'background-color'|'border-top-color'|'color', token:string){
  await expect(control).toBeVisible();
  await expect.poll(()=>control.evaluate((element,{property,token})=>{
    const probe=document.createElement('span');
    probe.style.setProperty('color',`var(${token})`,'important');
    element.parentElement!.append(probe);
    const expected=getComputedStyle(probe).color;
    probe.remove();
    const actual=getComputedStyle(element).getPropertyValue(property);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const context=canvas.getContext('2d')!;
    const rgba=(color:string)=>{
      context.clearRect(0,0,1,1);
      context.fillStyle='transparent';context.fillStyle=color;
      context.fillRect(0,0,1,1);
      return Array.from(context.getImageData(0,0,1,1).data);
    };
    const want=rgba(expected);
    return want[3]===255 && rgba(actual).every((channel,i)=>Math.abs(channel-want[i])<=1);
  },{property,token}),{message:property+' must use '+token}).toBe(true);
}

// Dialog hierarchy contract: one filled CTA, palette tokens, and readable text.
export async function expectDialogCTA(dialog:Locator, primaryName:string, secondaryKind:'secondary'|'danger-secondary'|null='secondary'){
  await dialog.page().mouse.move(2,2);
  const primary=dialog.locator('[data-dialog-cta="primary"]');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveAccessibleName(primaryName);
  await semanticColor(primary,'background-color','--cta-primary-bg');
  await semanticColor(primary,'color','--cta-primary-text');
  if(secondaryKind){
    const peer=dialog.locator(`[data-dialog-cta="${secondaryKind}"]`);
    await expect(peer).toHaveCount(1);
    await semanticColor(peer,'background-color',secondaryKind==='secondary'?'--bg-surface':'--status-danger-bg');
    await semanticColor(peer,'color',secondaryKind==='secondary'?'--text-primary':'--status-danger-text');
  }
  const minimumContrast=await dialog.locator('[data-dialog-cta]').evaluateAll(nodes=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d')!;
    const lum=(color:string)=>{
      ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
      const rgb=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(c=>{
        const x=c/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
      });
      return .2126*rgb[0]!+.7152*rgb[1]!+.0722*rgb[2]!;
    };
    return Math.min(...nodes.map(node=>{
      const cs=getComputedStyle(node),a=lum(cs.color),b=lum(cs.backgroundColor);
      return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    }));
  });
  expect(minimumContrast).toBeGreaterThanOrEqual(4.5);
  await primary.hover();
  await semanticColor(primary,'background-color','--cta-primary-hover');
  await dialog.page().mouse.move(2,2);
  await semanticColor(primary,'background-color','--cta-primary-bg');
}

// Checkout uses the same outer rail as the rest of V1. Only each panel's
// contents have a readable measure: the page, header and divider stay put.
export async function expectFullBleedCheckoutRail(page:Page, container:Locator, workspace:Locator){
  const outer=await page.locator('.storefront-content').evaluate(el=>{
    const cs=getComputedStyle(el),r=el.getBoundingClientRect();
    return {width:el.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),
      x:r.x+parseFloat(cs.borderLeftWidth)+parseFloat(cs.paddingLeft),
      cap:cs.getPropertyValue('--container-max-width').trim()};
  });
  const rail=await container.evaluate(el=>{
    const cs=getComputedStyle(el),r=el.getBoundingClientRect();
    return {width:r.width,x:r.x,left:parseFloat(cs.paddingLeft),right:parseFloat(cs.paddingRight)};
  });
  const b=(await workspace.boundingBox())!;
  // Full bleed is relative to the design-system shell, which remains
  // centred and capped even on ultrawide desktop monitors.
  expect(outer.cap).toMatch(/^\d+(?:\.\d+)?px$/);
  const expectedWidth=Math.min(outer.width,parseFloat(outer.cap));
  const expectedX=outer.x+(outer.width-expectedWidth)/2;
  expect(Math.abs(rail.width-expectedWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(rail.x-expectedX)).toBeLessThanOrEqual(2);
  expect(Math.abs(b.x-rail.x-rail.left)).toBeLessThanOrEqual(2);
  expect(Math.abs(b.width-(rail.width-rail.left-rail.right))).toBeLessThanOrEqual(2);
}

export async function expectCheckoutContentMeasure(panel:Locator, max:number){
  const metrics=await panel.evaluate(el=>{
    const cs=getComputedStyle(el);
    const left=parseFloat(cs.paddingLeft),right=parseFloat(cs.paddingRight);
    return {width:el.clientWidth-left-right,left,right};
  });
  expect(metrics.width).toBeLessThanOrEqual(max+2);
  expect(Math.abs(metrics.left-metrics.right)).toBeLessThanOrEqual(2);
}

// Exercise the same mobile disclosure the shopper uses; desktop has no toggle.
export async function expandCheckoutPanel(page:Page, id:string){
  if((page.viewportSize()?.width??1280)>=768)return;
  await expect(page.locator('html')).toHaveAttribute('data-storefront-design',/^(v1|v2|v3)$/);
  if(await page.locator('html').getAttribute('data-storefront-design')!=='v1')return;
  const toggle=page.locator('#'+id+'-toggle');
  await expect(toggle).toBeVisible();
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}

// Measure the rendered artwork rather than trusting a CSS declaration: the
// space between actual product rows must remain legible on compact screens.
export async function expectVerticalRowGap(artwork:Locator,minGap:number){
  await expect(artwork.first()).toBeVisible();
  const bounds=await artwork.evaluateAll(nodes=>nodes.map(node=>{
    const r=node.getBoundingClientRect();
    return {top:r.top,bottom:r.bottom,height:r.height};
  }));
  expect(bounds.length).toBeGreaterThan(1);
  for(let i=1;i<bounds.length;i++){
    expect(bounds[i].height).toBeCloseTo(64,0);
    expect(bounds[i].top-bounds[i-1].bottom).toBeGreaterThanOrEqual(minGap-1);
  }
}

// An asynchronous CTA can change text/icon and enabled status, but its
// reserved box must not change size. Scroll position is intentionally ignored.
export async function captureButtonSize(button:Locator){
 await expect(button).toBeVisible();
 await button.page().evaluate(()=>document.fonts.ready);
 const box=await button.boundingBox();expect(box).not.toBeNull();
 return {width:box!.width,height:box!.height};
}
export async function expectButtonSize(button:Locator,before:{width:number;height:number}){
 const box=await button.boundingBox();expect(box).not.toBeNull();
 expect(Math.abs(box!.width-before.width)).toBeLessThanOrEqual(1);
 expect(Math.abs(box!.height-before.height)).toBeLessThanOrEqual(1);
}

/** A mobile accordion has one physical card and a contiguous body, not two
 * independent sibling surfaces. Measure the rendered text and card geometry. */
export async function expectJoinedDisclosure(page:Page, id:string) {
  const toggle=page.locator('#'+id+'-toggle');
  const body=page.locator('#'+id);
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  await expect(body).toBeVisible();
  const geometry=await toggle.evaluate((el,bodyId)=>{
    const card=el.closest('.dop-checkout-card')!;
    const content=document.getElementById(bodyId)!;
    const title=el.querySelector('.dop-checkout-disclosure-title')!;
    const range=document.createRange();range.selectNodeContents(title);
    const h=el.getBoundingClientRect(),b=content.getBoundingClientRect(),c=card?.getBoundingClientRect();
    return {contained:!!card&&card.contains(content),lineCount:range.getClientRects().length,deltaX:b.x-h.x,deltaWidth:b.width-h.width,seam:b.y-h.bottom,inset:c?h.y-c.y:-1,bottom:c?c.bottom-b.bottom:-1};
  },id);
  expect(geometry.contained,id).toBe(true);
  expect(geometry.lineCount,id).toBe(1);
  expect(Math.abs(geometry.deltaX),id).toBeLessThanOrEqual(1);
  expect(Math.abs(geometry.deltaWidth),id).toBeLessThanOrEqual(1);
  expect(Math.abs(geometry.seam),id).toBeLessThanOrEqual(1);
  expect(geometry.inset,id).toBeGreaterThanOrEqual(0);
  expect(geometry.bottom,id).toBeGreaterThanOrEqual(0);
}
