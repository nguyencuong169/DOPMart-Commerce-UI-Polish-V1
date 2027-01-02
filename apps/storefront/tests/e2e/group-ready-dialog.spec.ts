import {expect,test,type Page} from '@playwright/test';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {expectDialogCTA} from './visualFixture';

const product={id:'sku-07617',name:'Red Bull Extra',unit:'Lon 250ml',price:11200,imagePath:'uploads/products/sku-07617/can.webp',category:'drinks',active:true,inventory:{quantity:80,reservedQuantity:0},units:[]};
async function roomFixture(page:Page,owner:boolean,last:boolean){
  const state={status:'OPEN',ready:false,requests:0,revision:1,fail:false,otherReady:last,qty:2,mutationCalls:0,loseMutation:false,loseRead:false,loseReadOnMutation:false,left:false,removed:false,extensions:0,removedBeforeWrite:false};
  const customerId=owner?'host':'member';
  const expiresAt=new Date(Date.now()+28*60000).toISOString();
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-ready'));
  const snapshot=()=>{
    const items=(id:string,qty:number)=>qty?[{id:'item-'+id,productId:product.id,unitId:'',unitMultiplier:1,availableUnitStock:80,quantity:qty,product}]:[];
    const members=[
      {id:'host-member',customerId:'host',customer:{id:'host',name:'Thanh'},isMe:owner,readyAt:(owner?state.ready:state.otherReady)?new Date().toISOString():null,items:items('host',owner?state.qty:1)},
      {id:'guest-member',customerId:'member',customer:{id:'member',name:'Hương'},isMe:!owner,readyAt:(!owner?state.ready:state.otherReady)?new Date().toISOString():null,items:items('guest',owner?1:state.qty)},
    ];
    return {id:'ready-room',inviteCode:'ready-fixture',name:'Đơn nhóm DOP Mart',status:state.status,expiresAt:new Date(Date.parse(expiresAt)+state.extensions*1800000).toISOString(),createdAt:new Date().toISOString(),revision:state.revision,ownerId:'host',owner:{id:'host',name:'Thanh'},isOwner:owner,isMember:!state.left,members:state.removed?[members[0]]:members,items:members.flatMap(m=>m.items),total:(state.qty+1)*product.price,itemCount:state.qty+1};
  };
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/group-orders/invite/ready-fixture')){
      if(state.loseRead)return route.abort('failed');
      if(state.removedBeforeWrite&&state.left){
        const {members,items,total,itemCount,...preview}=snapshot();
        return route.fulfill({json:preview});
      }
      return route.fulfill({json:snapshot()});
    }
    if(path.includes('/group-orders/ready-room/items/') || /\/group-orders\/ready-room\/(cancel|leave|extend|members\/guest-member)$/.test(path)){
      state.mutationCalls++;state.revision++;
      if(state.removedBeforeWrite){state.left=true;return route.fulfill({status:403,json:{message:'Join this group first'}});}
      if(path.includes('/items/'))state.qty=route.request().postDataJSON().quantity;
      else if(path.endsWith('/cancel'))state.status='CANCELLED';
      else if(path.endsWith('/leave'))state.left=true;
      else if(path.endsWith('/extend'))state.extensions++;
      else state.removed=true;
      if(state.loseReadOnMutation)state.loseRead=true;
      if(state.loseMutation)return route.abort('failed');
      return route.fulfill({json:snapshot()});
    }
    if(path.endsWith('/group-orders/ready-room/ready')){
      state.requests++;
      if(state.fail)return route.fulfill({status:503,json:{message:'Unavailable'}});
      state.ready=true;state.revision++;if(state.otherReady)state.status='LOCKED';
      return route.fulfill({json:snapshot()});
    }
    const data=path.endsWith('/commerce/profile')?{id:customerId,name:owner?'Thanh':'Hương',email:'qa@example.test'}:path.endsWith('/products')?[product]:path.endsWith('/categories')?[{id:'drinks',name:'Đồ uống'}]:[];
    return route.fulfill({json:data});
  });
  await page.route('**/uploads/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^.*\/uploads\//,'uploads/');
    const candidates=[resolve(process.cwd(),'apps/api',path),resolve(process.cwd(),'../api',path)];
    const file=candidates.find(existsSync);return file?route.fulfill({path:file}):route.fulfill({status:404,body:''});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  return state;
}

for(const design of ['v1','v3'])for(const width of [320,390,1440])for(const owner of [false,true]){
  test(`${design} ${owner?'owner':'member'} ready confirmation at ${width}`,async({page})=>{
    await page.setViewportSize({width,height:width<700?844:900});
    const state=await roomFixture(page,owner,true);
    await page.goto('/group-order/ready-fixture?ui='+design);
    const trigger=page.getByRole('button',{name:'Xác nhận chọn xong',exact:true});
    await expect(trigger).toBeEnabled();await trigger.click();
    if(process.env.GROUP_READY_BEFORE) {
      await expect(page.getByRole('group',{name:'Xác nhận chốt món'})).toBeVisible();
      if(width!==320)await page.screenshot({path:`/tmp/ready-before-${design}-${owner?'owner':'member'}-${width}.png`});
      return;
    }
    const dialog=page.getByRole('dialog',{name:/Chốt món/});
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('2 đơn vị');
    await expect(dialog).toContainText('22.400đ');
    await expect(dialog).toContainText('không thể sửa món');
    await expect(dialog.getByRole('button',{name:'Tiếp tục chọn món'})).toBeFocused();
    const rect=await dialog.boundingBox();
    expect(rect!.x).toBeGreaterThanOrEqual(0);expect(rect!.x+rect!.width).toBeLessThanOrEqual(width);
    expect(rect!.height).toBeLessThanOrEqual(width<700?844:900);
    if(process.env.CAPTURE_READY && width!==320)await page.screenshot({path:`/tmp/ready-after-${design}-${owner?'owner':'member'}-${width}.png`});
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);expect(state.requests).toBe(0);
    await expect(trigger).toBeFocused();
    await trigger.click();await dialog.getByRole('button',{name:'Tiếp tục chọn món'}).click();
    expect(state.requests).toBe(0);await expect(trigger).toBeFocused();
    await trigger.click();state.fail=true;
    await dialog.getByRole('button',{name:'Chốt món',exact:true}).click();
    await expect(dialog.getByRole('alert')).toContainText('Chưa thể chốt');
    expect(state.requests).toBe(1);
    state.fail=false;
    await dialog.getByRole('button',{name:'Chốt món',exact:true}).click();
    await expect(dialog).toHaveCount(0);expect(state.requests).toBe(2);
    await expect(trigger).toHaveCount(0);
    if(owner){await expect(page.getByText('Người nhận',{exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'Người nhận'})).not.toHaveAttribute('tabindex','-1');}
    else {await expect(page.getByText('Giỏ hàng đã khóa',{exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Giỏ hàng đã khóa'})).toBeFocused();}
  });
}
for(const design of ['v1','v3']){
  test(`${design} dialog closes when host cancels during confirmation`,async({page})=>{
    const state=await roomFixture(page,false,false);await page.goto('/group-order/ready-fixture?ui='+design);
    await page.getByRole('button',{name:'Xác nhận chọn xong',exact:true}).click();
    await expect(page.getByRole('dialog',{name:/Chốt món/})).toBeVisible();
    state.status='CANCELLED';state.revision++;
    await expect(page.getByRole('dialog',{name:/Chốt món/})).toHaveCount(0,{timeout:12000});
    expect(state.requests).toBe(0);
  });
}

for(const design of ['v1','v3']){
  test(`${design} empty own share and waiting room confirmation`,async({page})=>{
    const state=await roomFixture(page,true,false);state.qty=0;
    await page.goto('/group-order/ready-fixture?ui='+design);
    const trigger=page.getByRole('button',{name:'Xác nhận chọn xong',exact:true});
    await trigger.click();
    const d=page.getByRole('dialog',{name:/Chốt món/});
    await expect(d).toContainText('0 đơn vị');
    await expect(d).toContainText('không có món');
    await page.mouse.click(3,3);
    await expect(d).toHaveCount(0);expect(state.requests).toBe(0);
    await trigger.click();await d.getByRole('button',{name:'Chốt món',exact:true}).click();
    await expect(d).toHaveCount(0);expect(state.requests).toBe(1);
    await expect(page.getByText('Bạn đã chốt. Đang chờ các thành viên còn lại.',{exact:true})).toBeVisible();
    expect(state.status).toBe('OPEN');
  });
}

test('V1 reconciles changed quantity after a lost group mutation response',async({page})=>{
 const state=await roomFixture(page,true,false);state.loseMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 const more=page.getByRole('button',{name:'Tăng số lượng red bull extra'});
 await expect(more).toBeEnabled();await more.click();
 await expect(page.getByRole('group',{name:'Số lượng Red Bull Extra'}).locator('output')).toHaveText('3');
 await expect(page.locator('.gs-delivery-error')).toHaveCount(0);
 expect(state.mutationCalls).toBe(1);
});
test('V1 reconciles a lost extend response before allowing another extension',async({page})=>{
 const state=await roomFixture(page,true,false);state.loseMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 const extend=page.getByRole('button',{name:'Gia hạn 30 phút'});
 await expect(extend).toBeEnabled();await extend.click();
 await expect(extend).toBeEnabled();
 await expect(page.locator('.gs-delivery-error')).toHaveCount(0);
 expect(state.extensions).toBe(1);expect(state.mutationCalls).toBe(1);
});
test('V1 reconciles a lost leave response by returning to personal cart',async({page})=>{
 const state=await roomFixture(page,false,false);state.loseMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 await page.getByRole('button',{name:'Rời nhóm',exact:true}).click();
 await page.getByRole('button',{name:'Xác nhận rời nhóm',exact:true}).click();
 await expect(page).toHaveURL(/\/cart/);
 expect(state.mutationCalls).toBe(1);expect(state.left).toBe(true);
});

test('V1 group mutation stays unconfirmed and disabled while read is unavailable',async({page})=>{
 const state=await roomFixture(page,true,false);state.loseMutation=true;state.loseReadOnMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 const mobile=(page.viewportSize()?.width??1280)<768;
 const dock=page.getByRole('button',{name:'Menu đặt hàng nhóm'});
 const menu=page.getByRole('dialog',{name:'Đặt hàng nhóm'});
 if(mobile)await dock.click();
 const extend=(mobile?menu:page).getByRole('button',{name:'Gia hạn 30 phút'});
 await expect(extend).toBeEnabled();await extend.click();
 await expect(page.getByText('Chưa xác nhận được thay đổi.',{exact:false})).toBeVisible();
 if(mobile)await dock.click();
 await expect(extend).toBeDisabled();expect(state.extensions).toBe(1);expect(state.mutationCalls).toBe(1);
 state.loseRead=false;await expect(extend).toBeEnabled({timeout:12000});await expect(page.locator('.gs-delivery-error')).toHaveCount(0);expect(state.mutationCalls).toBe(1);
});
test('V1 reconciles a lost cancel response without issuing a second cancel',async({page})=>{
 const state=await roomFixture(page,true,false);state.loseMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 await page.getByRole('button',{name:'Hủy nhóm',exact:true}).click();
 await page.getByRole('button',{name:'Xác nhận hủy nhóm',exact:true}).click();
 const result=page.getByRole('dialog',{name:'Nhóm đã hủy'});
 await expect(result).toBeVisible();
 await expect(page.getByTestId('group-invite-state')).toHaveCount(0);
 await expect(page).toHaveURL(/group-order\/ready-fixture/);
 await page.keyboard.press('Escape');await expect(result).toBeVisible();
 await result.getByRole('button',{name:'OK, về trang chủ'}).click();
 await expect(page).toHaveURL(/\/(?:\?ui=v1)?$/);
 expect(state.mutationCalls).toBe(1);expect(state.status).toBe('CANCELLED');
 expect(await page.evaluate(()=>localStorage.getItem('dop_group_shopping_v1'))).toBeNull();
});
test('V1 reconciles a lost member-removal response',async({page})=>{
 const state=await roomFixture(page,true,false);state.loseMutation=true;
 await page.goto('/group-order/ready-fixture?ui=v1');
 await page.getByRole('button',{name:'Xóa Hương khỏi nhóm',exact:true}).click();
 const removeDialog=page.getByRole('dialog',{name:'Xác nhận xóa Hương khỏi nhóm'});
 await expectDialogCTA(removeDialog,'Xóa khỏi nhóm');
 await removeDialog.getByRole('button',{name:'Xóa khỏi nhóm',exact:true}).click();
 await expect(page.getByRole('button',{name:'Xóa Hương khỏi nhóm',exact:true})).toHaveCount(0);
 await expect(page.locator('.gs-delivery-error')).toHaveCount(0);
 expect(state.mutationCalls).toBe(1);expect(state.removed).toBe(true);
});

test('V1 concurrent member quantity conflict keeps authoritative quantity and allows one explicit retry', async ({page}) => {
  const state = await roomFixture(page, true, false);
  let attempts = 0;
  await page.route('**/api/commerce/group-orders/ready-room/items/**', async route => {
    attempts++;
    if (attempts === 1) {
      state.revision++;
      return route.fulfill({status:409, json:{message:'Group changed while updating; refresh and retry'}});
    }
    await route.fallback();
  });
  await page.goto('/group-order/ready-fixture?ui=v1');
  const more = page.getByRole('button',{name:'Tăng số lượng red bull extra'});
  const qty = page.getByRole('group',{name:'Số lượng Red Bull Extra'}).locator('output');
  await expect(more).toBeEnabled();
  await more.click();
  await expect(page.getByRole('alert').filter({hasText:'Chưa cập nhật số lượng'})).toContainText('kiểm tra và thử lại nếu nhóm còn mở');
  await expect(qty).toHaveText('2');
  await expect(more).toBeEnabled();
  expect(attempts).toBe(1);
  await more.click();
  await expect(qty).toHaveText('3');
  await expect(page.getByRole('alert').filter({hasText:'Chưa cập nhật số lượng'})).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(state.mutationCalls).toBe(1);
});


test('V1 removed member sees invitation preview without losing their valid account',async({page})=>{
 const state=await roomFixture(page,false,false);
 await page.goto('/group-order/ready-fixture?ui=v1');
 const plus=page.getByRole('button',{name:'Tăng số lượng red bull extra'});
 await expect(plus).toBeEnabled();
 state.removedBeforeWrite=true;
 await plus.click();
 await expect(page.getByText('Bạn không còn là thành viên của nhóm này.')).toBeVisible();
 await expect(plus).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Tham gia nhóm'})).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBe('fixture-ready');
});

for (const status of ['OPEN','LOCKED']) test('V1 mobile dock cancel is visible and requires confirmation '+status,async({page})=>{
  await page.setViewportSize({width:320,height:844});
  const state=await roomFixture(page,true,false);state.status=status;
  await page.goto('/group-order/ready-fixture?ui=v1');
  const dock=page.getByRole('button',{name:'Menu đặt hàng nhóm'});
  const headerCancel=page.locator('.gs-head').getByRole('button',{name:'Hủy nhóm',exact:true});
  if(status==='OPEN'){await expect(headerCancel).toBeHidden();await dock.click();}
  const cancel=status==='OPEN'?page.getByRole('dialog',{name:'Đặt hàng nhóm'}).getByRole('button',{name:'Hủy nhóm',exact:true}):headerCancel;
  await expect(cancel).toBeVisible();
  const box=(await cancel.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y+box.height).toBeLessThanOrEqual(844);
  await cancel.click();
  const confirm=page.getByRole('dialog',{name:'Xác nhận hủy nhóm'});
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole('button',{name:'Giữ nhóm'})).toBeFocused();
  await expect(confirm).toContainText('Giỏ cá nhân giữ nguyên');
  await confirm.getByRole('button',{name:'Giữ nhóm'}).click();
  await expect(status==='OPEN'?dock:headerCancel).toBeFocused();expect(state.mutationCalls).toBe(0);
  if(status==='OPEN')await dock.click();await cancel.click();await confirm.getByRole('button',{name:'Xác nhận hủy nhóm'}).click();
  const result=page.getByRole('dialog',{name:'Nhóm đã hủy'});
  await expect(result).toBeVisible();
  await expect(result.getByRole('button',{name:'OK, về trang chủ'})).toBeFocused();
  await page.mouse.click(2,2);await expect(result).toBeVisible();
  await result.getByRole('button',{name:'OK, về trang chủ'}).click();
  await expect(page).toHaveURL(/\/(?:\?ui=v1)?$/);
  expect(state.status).toBe('CANCELLED');expect(state.mutationCalls).toBe(1);
});

test("V1 cancel request with lost response and unavailable read waits for authoritative completion",async({page})=>{
  const state=await roomFixture(page,true,false);
  state.loseMutation=true;state.loseReadOnMutation=true;
  await page.goto('/group-order/ready-fixture?ui=v1');
  await page.getByRole('button',{name:'Hủy nhóm',exact:true}).click();
  const confirm=page.getByRole('dialog',{name:'Xác nhận hủy nhóm'});
  await confirm.getByRole('button',{name:'Xác nhận hủy nhóm'}).click();
  await expect(confirm.getByRole('alert')).toContainText('Chưa xác nhận được thay đổi');
  await expect(confirm.getByRole('button',{name:'Xác nhận hủy nhóm'})).toBeDisabled();
  await expect(page.getByRole('dialog',{name:'Nhóm đã hủy'})).toHaveCount(0);
  expect(state.mutationCalls).toBe(1);
  state.loseRead=false;
  const result=page.getByRole('dialog',{name:'Nhóm đã hủy'});
  await expect(result).toBeVisible({timeout:15000});
  await expect(page.getByTestId('group-invite-state')).toHaveCount(0);
  expect(state.mutationCalls).toBe(1);
  await result.getByRole('button',{name:'OK, về trang chủ'}).click();
  await expect(page).toHaveURL(/\/(?:\?ui=v1)?$/);
});

test('V1 group extension locks the exact common CTA while server response is pending',async({page})=>{
 const state=await roomFixture(page,true,false);
 let release=()=>{};const gate=new Promise<void>(r=>release=r);let started=0;
 await page.route('**/api/commerce/group-orders/ready-room/extend',async route=>{started++;await gate;return route.fallback();});
 await page.goto('/group-order/ready-fixture?ui=v1');
 const extend=page.getByRole('button',{name:'Gia hạn 30 phút'});
 try{
  await extend.click();await expect.poll(()=>started).toBe(1);
  await expect(extend).toHaveClass(/dop-async-button/);await expect(extend).toHaveAttribute('aria-busy','true');await expect(extend).toBeDisabled();
  await expect(extend).toContainText('Đang gia hạn…');
  await extend.evaluate(el=>(el as HTMLButtonElement).click());expect(started).toBe(1);
 }finally{release();}
 await expect(extend).toBeEnabled();expect(state.extensions).toBe(1);expect(state.mutationCalls).toBe(1);
});


for(const owner of [true,false])test('V1 mobile contextual group actions and exact decrement '+owner,async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const state=await roomFixture(page,owner,false);
  await page.goto('/group-order/ready-fixture?ui=v1');
  const own=page.getByRole('region',{name:'Giỏ hàng của bạn'});
  const stepper=own.locator('.purchase-quantity');
  await expect(stepper.locator('output')).toHaveText('2');
  await stepper.getByRole('button',{name:/Giảm số lượng/}).click();
  await expect(stepper.locator('output')).toHaveText('1');
  await stepper.getByRole('button',{name:/Xóa Red Bull Extra/}).click();
  await expect(stepper).toHaveCount(0);expect(state.qty).toBe(0);
  const dock=page.getByRole('button',{name:'Menu đặt hàng nhóm'});await dock.click();
  const menu=page.getByRole('dialog',{name:'Đặt hàng nhóm'});
  await expect(menu.getByRole('button',{name:'Mời thành viên'})).toBeVisible();
  if(owner){
    await menu.getByRole('button',{name:'Gia hạn 30 phút'}).click();
    await expect.poll(()=>state.extensions).toBe(1);
    await dock.click();await menu.getByRole('button',{name:'Xóa thành viên'}).click();
    await menu.getByRole('button',{name:'Xóa Hương'}).click();
    const dialog=page.getByRole('dialog',{name:'Xác nhận xóa Hương khỏi nhóm'});
    await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Giữ lại'}).click();expect(state.removed).toBe(false);
    await dock.click();await menu.getByRole('button',{name:'Xóa thành viên'}).click();await menu.getByRole('button',{name:'Xóa Hương'}).click();
    await dialog.getByRole('button',{name:'Xóa khỏi nhóm'}).click();
    await expect.poll(()=>state.removed).toBe(true);
  }else{
    await expect(menu.getByRole('button',{name:'Gia hạn 30 phút'})).toHaveCount(0);
    await expect(menu.getByRole('button',{name:'Xóa thành viên'})).toHaveCount(0);
    await expect(menu.getByRole('button',{name:'Rời nhóm'})).toBeVisible();
    await page.keyboard.press('Escape');
  }
});

for(const width of [320,390,430])test('V1 four bottom submenus share hierarchy and semantic states '+width,async({page})=>{
  await page.setViewportSize({width,height:width===320?640:844});
  await roomFixture(page,true,false);
  await page.goto('/group-order/ready-fixture?ui=v1');
  await expect(page.getByRole('button',{name:'Menu đặt hàng nhóm',exact:true})).toBeVisible();
  const cases=[
    ['Menu ưu đãi','Ưu đãi','Tất cả ưu đãi'],
    ['Menu cộng đồng','Cộng đồng','Gian hàng liên kết'],
    ['Menu tài khoản','Menu tài khoản','Đơn hàng'],
    ['Menu đặt hàng nhóm','Đặt hàng nhóm','Mời thành viên'],
  ] as const;
  const measurements=[];
  for(const [trigger,title,label] of cases){
    const opener=page.getByRole('button',{name:trigger,exact:true});
    await opener.click();
    const sheet=page.getByRole('dialog',{name:title,exact:true});
    await expect(sheet).toBeVisible();
    const row=sheet.getByRole(title==='Đặt hàng nhóm'?'button':'link',{name:label,exact:true});
    await expect(row).toBeVisible();
    const stats=await row.evaluate(el=>{
      const css=getComputedStyle(el),icon=el.querySelector('svg')!,h=el.closest('dialog')!.querySelector('h2')!,head=getComputedStyle(h);
      const dialog=el.closest('dialog')!,box=el.getBoundingClientRect(),ib=icon.getBoundingClientRect(),d=dialog.getBoundingClientRect();
      const iconCss=getComputedStyle(icon);
      const resolveColor=(token:string)=>{const probe=document.createElement('span');probe.style.transition='none';probe.style.color=token;el.append(probe);const value=getComputedStyle(probe).color;probe.remove();return value;};
      const ink=resolveColor('var(--text-primary)');
      const iconInk=resolveColor(dialog.id==='mobile-deals-menu'||dialog.id==='mobile-community-menu'?'var(--v1-nav-accent)':dialog.id==='mobile-account-menu'?'var(--text-secondary)':'var(--commerce-ink)');
      return {font:css.fontSize,weight:css.fontWeight,family:css.fontFamily,color:css.color,ink,headerFont:head.fontSize,headerWeight:head.fontWeight,headerFamily:head.fontFamily,
        height:box.height,icon:ib.width,iconHeight:ib.height,iconBg:iconCss.backgroundColor,iconColor:iconCss.color,iconInk,rowBg:css.backgroundColor,
        width:box.width,dialogWidth:d.width,overflow:dialog.scrollWidth>dialog.clientWidth+1};
    });
    expect(stats.height).toBeGreaterThanOrEqual(44);
    expect(stats.icon).toBe(32);
    expect(stats.iconHeight).toBe(32);
    expect(stats.iconBg).toBe('rgba(0, 0, 0, 0)');
    expect(stats.iconColor,title).toBe(stats.iconInk);
    expect(stats.color).toBe(stats.ink);
    expect(stats.overflow).toBe(false);
    expect(stats.dialogWidth).toBeCloseTo(width,0);
    measurements.push(stats);
    if(title==='Đặt hàng nhóm'){
      const destructive=sheet.getByRole('button',{name:'Hủy nhóm',exact:true});
      await expect(destructive).toBeVisible();
      const colors=await destructive.evaluate(el=>{let probe=document.createElement('span');probe.style.color='var(--status-danger-text)';el.append(probe);let expected=getComputedStyle(probe).color;probe.remove();const icon=getComputedStyle(el.querySelector('svg')!);return {expected,actual:getComputedStyle(el).color,icon:icon.color,background:icon.backgroundColor};});
      expect(colors.actual).toBe(colors.expected);
      expect(colors.icon).toBe(colors.expected);
      expect(colors.background).toBe('rgba(0, 0, 0, 0)');
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
  }
  const [reference,...rest]=measurements;
  for(const actual of rest)for(const key of ['font','weight','family','headerFont','headerWeight','headerFamily','height','icon','iconBg','rowBg'] as const){
    expect(actual[key],key).toEqual(reference![key]);
  }
});

test('V1 offline room locks already-open ready dialog and never submits on reconnect',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const state=await roomFixture(page,true,false);
  await page.goto('/group-order/ready-fixture?ui=v1');
  await page.getByRole('button',{name:'Xác nhận chọn xong',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:/Chốt món/});
  const confirm=dialog.getByRole('button',{name:'Chốt món',exact:true});
  await expect(confirm).toBeEnabled();
  await page.context().setOffline(true);
  await expect(confirm).toBeDisabled();
  expect(state.requests).toBe(0);
  await expect(dialog.getByRole('status')).toContainText('Chờ kết nối lại');
  if(process.env.CAPTURE_GROUP_OFFLINE)await page.screenshot({path:'/tmp/group-offline-'+process.env.CAPTURE_GROUP_OFFLINE+'.png'});
  state.qty=3;state.revision++;
  await page.context().setOffline(false);
  await expect(confirm).toBeEnabled();
  await expect(dialog).toContainText('3 đơn vị');
  expect(state.requests).toBe(0);
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  expect(state.requests).toBe(1);
});

for (const width of [390,1440]) for (const kind of ['confirmation','ready'] as const) {
  test(`V1 ${kind} native GSAP transition and cleanup ${width}`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    const state=await roomFixture(page,true,false);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('/group-order/ready-fixture?ui=v1');
    const trigger=page.getByRole('button',{name:kind==='ready'?'Xác nhận chọn xong':'Hủy nhóm',exact:true});
    // Warm the optional core, then observe the transient marker in the
    // browser itself instead of relying on locator polling between frames.
    const selector=kind==='ready'?'.group-ready-dialog':'.v1-confirmation-dialog';
    const dialog=page.locator(selector);
    const open=async()=>{
      if(kind==='confirmation'&&width<768&&!await trigger.isVisible())await page.getByRole('button',{name:'Menu đặt hàng nhóm'}).click();
      await trigger.click();
    };
    await open();await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-dialog-preparing',/./);
    await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
    await page.evaluate(selector=>{
      const observed=new Promise<{modal:boolean;focus:boolean}|null>(resolve=>{
        const observer=new MutationObserver(()=>{
          const el=document.querySelector<HTMLDialogElement>(selector+'[open]');
          if(el?.dataset.dialogMotion==='enter'){
            resolve({modal:el.open,focus:el.contains(document.activeElement)});observer.disconnect();
          }
        });
        observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-dialog-motion']});
        setTimeout(()=>{observer.disconnect();resolve(null);},3500);
      });
      Object.assign(window,{groupEntranceObserved:observed});
    },selector);
    await open();
    const entrance=await page.evaluate(()=> (window as Window & {groupEntranceObserved?:Promise<{modal:boolean;focus:boolean}|null>}).groupEntranceObserved);
    expect(entrance).not.toBeNull();
    if(!entrance)throw new Error('Missing dialog entrance');
    expect(entrance.modal).toBe(true);
    expect(entrance.focus).toBe(true);
    if(kind==='confirmation'){
      expect(await dialog.locator('.v1-confirmation-actions').evaluate(e=>getComputedStyle(e).transform)).toBe('none');
    }else{
      expect(await dialog.locator('.grd-title,.grd-actions').evaluateAll(elements=>elements.map(e=>{
        const style=getComputedStyle(e);return [style.transform,style.opacity];
      }))).toEqual([['none','1'],['none','1']]);
      await expect(dialog.getByRole('button',{name:'Chốt món',exact:true})).toBeEnabled();
    }
    await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
    expect(await dialog.evaluate(e=>({transform:getComputedStyle(e).transform,opacity:getComputedStyle(e).opacity,backdrop:getComputedStyle(e,'::backdrop').opacity}))).toEqual({transform:'none',opacity:'1',backdrop:'1'});
    await expectDialogCTA(dialog,kind==='ready'?'Chốt món':'Xác nhận hủy nhóm');
    if(process.env.CAPTURE_DIALOG_MOTION)await page.screenshot({path:`${process.env.CAPTURE_DIALOG_MOTION}/after-${kind}-${width}.png`});
    await dialog.evaluate(node=>{
      const el=node as HTMLElement;
      const observed=new Promise<boolean>(resolve=>{
        const observer=new MutationObserver(()=>{
          if(el.dataset.dialogMotion==='leave'){
            resolve(el.inert);observer.disconnect();
          }
        });
        observer.observe(el,{attributes:true,attributeFilter:['data-dialog-motion','inert']});
        setTimeout(()=>{observer.disconnect();resolve(false);},2000);
      });
      Object.assign(window,{groupLeaveObserved:observed});
    });
    await page.keyboard.press('Escape');
    expect(await page.evaluate(()=> (window as Window & {groupLeaveObserved?:Promise<boolean>}).groupLeaveObserved)).toBe(true);
    await expect(dialog).toHaveCount(0);
    expect(state.requests+state.mutationCalls).toBe(0);
    expect(await page.locator('dialog[open]').count()).toBeLessThanOrEqual(kind==='confirmation'&&width<768?1:0);
    // The modal can be reopened and dismissed again without a stale GSAP context.
    if(kind==='confirmation'&&width<768 && !await trigger.isVisible()) await page.getByRole('button',{name:'Menu đặt hàng nhóm'}).click();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(state.requests+state.mutationCalls).toBe(0);
  });
}
test('V1 reduced-motion group dialog never transforms and restores focus', async ({page})=>{
  const state=await roomFixture(page,true,false);
  await page.goto('/group-order/ready-fixture?ui=v1');
  const trigger=page.getByRole('button',{name:'Xác nhận chọn xong',exact:true});
  await trigger.click();
  const dialog=page.locator('.group-ready-dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(e=>[getComputedStyle(e).transform,getComputedStyle(e.querySelector('.grd-icon')!).transform])).toEqual(['none','none']);
  await expect(dialog.getByRole('button',{name:'Tiếp tục chọn món'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(state.requests).toBe(0);
});

test('V1 dialog frame samples show backdrop fade, scale and icon choreography',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await roomFixture(page,true,false);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/group-order/ready-fixture?ui=v1');
  const trigger=page.getByRole('button',{name:'Xác nhận chọn xong',exact:true});
  // Warm the same lazy core once; do not make the cold path a motion dependency.
  await trigger.click();
  const dialog=page.locator('.group-ready-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const sampling=page.evaluate(()=>new Promise<Array<{time:number,opacity:number,backdrop:number,scale:number,icon:number,stableActions:boolean}>>(resolve=>{
    const frames:Array<{time:number,opacity:number,backdrop:number,scale:number,icon:number,stableActions:boolean}>=[];
    const start=performance.now();
    let observed=false;
    const sample=(time:number)=>{
      const el=document.querySelector<HTMLDialogElement>('.group-ready-dialog[open]');
      if(el?.dataset.dialogMotion==='enter'){
        observed=true;
        const style=getComputedStyle(el), icon=getComputedStyle(el.querySelector('.grd-icon')!);
        const scale=(transform:string)=>transform==='none'?1:new DOMMatrix(transform).a;
        const stableActions=[...el.querySelectorAll('.grd-title,.grd-actions')].every(target=>{
          const part=getComputedStyle(target);return part.transform==='none'&&part.opacity==='1';
        });
        frames.push({time,opacity:Number(style.opacity),backdrop:Number(getComputedStyle(el,'::backdrop').opacity),scale:scale(style.transform),icon:scale(icon.transform),stableActions});
      }else if(observed){resolve(frames);return;}
      if(time-start>1500){resolve(frames);return;}
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }));
  await trigger.click();
  const frames=await sampling;
  expect(frames.length).toBeGreaterThan(5);
  expect(frames.some(frame=>frame.opacity<.95&&frame.scale<.99)).toBe(true);
  expect(frames.some(frame=>frame.backdrop<.95)).toBe(true);
  expect(frames.some(frame=>frame.icon<.95)).toBe(true);
  expect(frames.some(frame=>frame.icon>1.003)).toBe(true);
  expect(Math.max(...frames.map(frame=>frame.icon))).toBeLessThan(1.04);
  expect(frames.every(frame=>frame.stableActions)).toBe(true);
  expect(frames.at(-1)!.opacity).toBeGreaterThan(.99);
  await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
  console.log('dialog motion samples',JSON.stringify({frames:frames.length,durationMs:Math.round(frames.at(-1)!.time-frames[0].time),largestFrameGapMs:Math.round(Math.max(...frames.slice(1).map((frame,index)=>frame.time-frames[index].time)))}));
});

for(const width of [390,1440])for(const kind of ['confirmation','ready'] as const)test('V1 dialog completes when reduced-motion changes mid-enter '+kind+' '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await roomFixture(page,true,false);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/group-order/ready-fixture?ui=v1');
  const ready=kind==='ready',selector=ready?'.group-ready-dialog':'.v1-confirmation-dialog';
  const trigger=page.getByRole('button',{name:ready?'Xác nhận chọn xong':'Hủy nhóm',exact:true});
  const open=async()=>{
    if(!ready&&width<768&&!await trigger.isVisible())await page.getByRole('button',{name:'Menu đặt hàng nhóm'}).click();
    await trigger.click();
  };
  const dialog=page.locator(selector);
  // Warm the optional animation module, without treating a cold import as a failing motion.
  await open();await expect(dialog).toBeVisible();await expect(dialog).not.toHaveAttribute('data-dialog-preparing',/./);await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  // Trigger the actual media preference change at the moment the entrance marker appears.
  // No Playwright locator round trips during the short tween.
  await page.exposeFunction('groupSwitchMotion',()=>page.emulateMedia({reducedMotion:'reduce'}));
  // Capture the first computed style upon marker removal, before another RAF can hide a stray CSS transition.
  await page.evaluate(selector=>{
    const observed=new Promise<{reduce:boolean;transform:string;inline:string;transitions:string[]}|null>(resolve=>{
      let seen=false;
      const observer=new MutationObserver(()=>{
        const el=document.querySelector<HTMLElement>(selector+'[open]');
        if(!el)return;
        if(el.dataset.dialogMotion==='enter'){
          if(!seen){seen=true;void (window as Window & {groupSwitchMotion?:()=>Promise<void>}).groupSwitchMotion?.();}
          return;
        }
        if(!seen)return;
        resolve({reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,transform:getComputedStyle(el).transform,inline:el.style.transform,
          transitions:el.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>(a as CSSTransition).transitionProperty)});
        observer.disconnect();
      });
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-dialog-motion']});
      setTimeout(()=>{observer.disconnect();resolve(null);},3500);
    });
    Object.assign(window,{groupReducedObserved:observed});
  },selector);
  await open();
  const observation=await page.evaluate(()=> (window as Window & {groupReducedObserved?:Promise<{reduce:boolean;transform:string;inline:string;transitions:string[]}|null>}).groupReducedObserved);
  expect(observation).toEqual({reduce:true,transform:'none',inline:'',transitions:[]});
  await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
  const transforms=await dialog.evaluate(async e=>{
    const samples:string[]=[];
    for(let i=0;i<5;i++){
      samples.push(getComputedStyle(e).transform);
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
    return samples;
  });
  expect(transforms).toEqual(Array(5).fill('none'));
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  if(ready||width>=768)await expect(trigger).toBeFocused();
  expect(state.requests+state.mutationCalls).toBe(0);
});

test('V1 Chốt món is keyboard actionable during entrance and locks a pending request',async({page})=>{
  const state=await roomFixture(page,true,false);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/group-order/ready-fixture?ui=v1');
  const trigger=page.getByRole('button',{name:'Xác nhận chọn xong',exact:true});
  const dialog=page.locator('.group-ready-dialog');
  // Warm lazy GSAP, then submit before the decorative sequence has finished.
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute('data-dialog-motion',/./);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  let release!:()=>void, attempts=0;
  const pending=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/group-orders/ready-room/ready',async route=>{
    attempts++;
    await pending;
    await route.fallback();
  });
  try{
    await trigger.click();
    await expect(dialog).toHaveAttribute('data-dialog-motion','enter');
    const confirm=dialog.getByRole('button',{name:'Chốt món',exact:true});
    // Focus and activate inside one browser task, so the test does not wait
    // for a moving ancestor to become stable as locator.click() would.
    await confirm.focus();
    await page.keyboard.press('Enter');
    await expect.poll(()=>attempts).toBe(1);
    await expect(dialog.getByRole('button',{name:'Đang chốt…',exact:true})).toBeDisabled();
    await expect(dialog.getByRole('button',{name:'Tiếp tục chọn món'})).toBeDisabled();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    expect(attempts).toBe(1);
  }finally{release();}
  await expect(dialog).toHaveCount(0);
  expect(attempts).toBe(1);
  expect(state.requests).toBe(1);
});

test('V1 group automatic read recovery clears only its initial load error',async({page})=>{
  const state=await roomFixture(page,true,false);state.loseRead=true;
  await page.goto('/group-order/ready-fixture?ui=v1');
  const error=page.getByText('Không tải được nhóm. Hãy kiểm tra kết nối và thử lại.',{exact:true});
  await expect(error).toBeVisible();
  state.loseRead=false;
  await expect(page.getByRole('button',{name:'Xác nhận chọn xong',exact:true})).toBeEnabled({timeout:12000});
  await expect(error).toHaveCount(0);
  expect(state.requests+state.mutationCalls).toBe(0);
});
test('V1 unknown invitation remains a terminal not-found result without background retry',async({page})=>{
  await roomFixture(page,true,false);
  let reads=0;
  await page.route('**/api/commerce/group-orders/invite/ready-fixture',r=>{reads++;return r.fulfill({status:404,json:{message:'Not found'}});});
  await page.goto('/group-order/ready-fixture?ui=v1');
  await expect(page.getByText('Không tìm thấy nhóm. Hãy kiểm tra mã hoặc xin link mời mới.',{exact:true})).toBeVisible();
  const initial=reads;
  await page.waitForTimeout(3100);
  expect(reads).toBe(initial);
  await expect(page.getByRole('link',{name:'Về Nhóm của tôi',exact:true})).toBeVisible();
});

test('V1 group initial failed read recovers by explicit retry',async({page})=>{
  const state=await roomFixture(page,true,false);state.loseRead=true;
  await page.goto('/group-order/ready-fixture?ui=v1');
  const retry=page.getByRole('button',{name:'Thử lại',exact:true});
  await expect(retry).toBeEnabled();
  state.loseRead=false;await retry.click();
  await expect(page.getByRole('button',{name:'Xác nhận chọn xong',exact:true})).toBeEnabled();
  await expect(page.getByText('Không tải được nhóm. Hãy kiểm tra kết nối và thử lại.',{exact:true})).toHaveCount(0);
  expect(state.requests+state.mutationCalls).toBe(0);
});
