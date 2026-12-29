import {expect,test,type Page} from '@playwright/test';

const product={id:'guest-integrity',name:'Món QA',price:12000,category:'drinks',unit:'Lon',active:true,
  units:[{id:'guest-unit',name:'Lon',price:12000,multiplier:1,isDefault:true}],inventory:{quantity:40,availableQuantity:40}};
const basket=[{id:product.id+':guest-unit',productId:product.id,unitId:'guest-unit',qty:2,stock:40,checked:true},{id:'unchecked',productId:'unchecked',qty:1,stock:40,checked:false}];
async function fixture(page:Page,partner=false){
  const state={price:12000,invalidQuote:false,invalidReceipt:false,invalidStatus:false,status:'pending',posts:[] as any[],quotes:0};
  await page.addInitScript(rows=>{if(!sessionStorage.getItem('guest-integrity-init')){sessionStorage.setItem('guest-integrity-init','yes');localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));}
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied');}}});
  },basket);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;let data:unknown=[];
    if(path==='/api/products')data=[partner?{...product,partnerStoreId:'qa-store'}:product];
    if(path.endsWith('/guest/quote')){
      state.quotes++;const body=route.request().postDataJSON(),items=body.lines.map((line:any)=>({...line,name:product.name,unitName:'Lon',unitPrice:state.price}));
      const subtotal=items.reduce((n:number,item:any)=>n+item.unitPrice*item.quantity,0);
      data={subtotal,total:subtotal,shippingFee:0,reviewToken:'qa-review',items:state.invalidQuote?[]:items};
    }
    if(path.endsWith('/guest/checkout')){
      const request=route.request().postDataJSON();state.posts.push(request);
      data=state.invalidReceipt?{status:'pending'}:{id:'order-integrity-qa',status:'pending',total:request.expectedTotal,method:request.delivery.method};
      state.invalidReceipt=false;
    }
    if(path.endsWith('/guest/status'))data=state.invalidStatus?{id:'order-integrity-qa',status:state.status}:{id:'order-integrity-qa',status:state.status,total:24000,method:'pickup'};
    return route.fulfill({json:data});
  });
  return state;
}
const submit=(page:Page)=>page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
const read=(page:Page)=>page.evaluate(()=>({cart:JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'),pending:JSON.parse(sessionStorage.getItem('dop_guest_checkout_pending_v1')||'null'),receipt:JSON.parse(sessionStorage.getItem('dop_guest_checkout_receipt_v1')||'null')}));
for(const width of [390,1440]){
  test('V1 guest rejects a malformed quote and resumes with verified current price '+width,async({page})=>{
    const s=await fixture(page);s.invalidQuote=true;
    await page.setViewportSize({width,height:900});await page.goto('/checkout?ui=v1');
    await expect(submit(page)).toBeDisabled();await expect(page.getByText('Chưa nhận được báo giá đầy đủ.',{exact:false})).toBeVisible();
    expect(s.posts).toHaveLength(0);s.invalidQuote=false;
    await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await expect(submit(page)).toBeEnabled();
    s.price=13000;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(page.locator('.guest-totals')).toContainText('26.000đ');expect(s.posts).toHaveLength(0);
    await expect(submit(page)).toBeEnabled();
  });
  test('V1 guest retains exact pending attempt on malformed committed receipt and verifies status '+width,async({page})=>{
    const s=await fixture(page);s.invalidReceipt=true;
    await page.setViewportSize({width,height:900});await page.goto('/checkout?ui=v1');await submit(page).click();
    await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
    const before=await read(page);expect(before.pending.key).toBe(s.posts[0].key);expect(before.receipt).toBeNull();expect(before.cart).toHaveLength(2);
    await page.reload();await page.getByRole('button',{name:'Kiểm tra lại đơn'}).click();
    await expect(page.getByText('order-integrity-qa',{exact:true})).toBeVisible();expect(s.posts).toHaveLength(2);expect(s.posts[1]).toEqual(s.posts[0]);
    expect((await read(page)).cart).toHaveLength(1);expect((await read(page)).pending).toBeNull();
    await page.getByRole('button',{name:'Sao chép'}).click();await expect(page.getByText('Không sao chép được.',{exact:false})).toBeVisible();
    await page.locator('.guest-receipt-code strong').selectText();expect(await page.evaluate(()=>getSelection()?.toString())).toBe('order-integrity-qa');
    s.invalidStatus=true;s.status='confirmed';await page.getByRole('button',{name:'Kiểm tra trạng thái'}).click();
    await expect(page.getByText('Chưa kiểm tra được trạng thái mới nhất.')).toBeVisible();expect((await read(page)).receipt.total).toBe(24000);
    s.invalidStatus=false;s.status='cancelled';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(page.getByRole('heading',{name:'Đơn đã bị hủy'})).toBeVisible();
    await expect(page.getByText('Tổng thanh toán khi nhận:',{exact:false})).toHaveCount(0);expect(s.posts).toHaveLength(2);
  });
  test('V1 partner restriction offers one login action and no guest submit '+width,async({page})=>{
    const s=await fixture(page,true);
    await page.setViewportSize({width,height:900});await page.goto('/cart?ui=v1');
    await expect(page.locator('.cart25-guest-restricted')).toBeVisible();
    await expect(page.locator('.cart25-guest-restricted')).toContainText('Cần đăng nhập để đặt hàng.');
    await page.getByRole('button',{name:/^Thanh toán/}).click();
    await expect(page.getByRole('heading',{name:'Món từ gian hàng liên kết'})).toBeVisible();
    await expect(page.locator('.guest-checkout-layout').getByRole('button',{name:/^Đăng nhập(?: để đặt hàng)?$/})).toHaveCount(1);
    await expect(submit(page)).toHaveCount(0);expect(s.quotes).toBe(0);expect(s.posts).toHaveLength(0);
  });
}
