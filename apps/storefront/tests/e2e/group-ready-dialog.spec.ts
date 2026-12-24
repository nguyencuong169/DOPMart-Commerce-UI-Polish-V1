import {expect,test,type Page} from '@playwright/test';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';

const product={id:'sku-07617',name:'Red Bull Extra',unit:'Lon 250ml',price:11200,imagePath:'uploads/products/sku-07617/can.webp',category:'drinks',active:true,inventory:{quantity:80},units:[]};
async function roomFixture(page:Page,owner:boolean,last:boolean){
  const state={status:'OPEN',ready:false,requests:0,revision:1,fail:false,otherReady:last,qty:2};
  const customerId=owner?'host':'member';
  const expiresAt=new Date(Date.now()+28*60000).toISOString();
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-ready'));
  const snapshot=()=>{
    const items=(id:string,qty:number)=>qty?[{id:'item-'+id,productId:product.id,unitId:'',quantity:qty,product}]:[];
    const members=[
      {id:'host-member',customerId:'host',customer:{id:'host',name:'Thanh'},isMe:owner,readyAt:(owner?state.ready:state.otherReady)?new Date().toISOString():null,items:items('host',owner?state.qty:1)},
      {id:'guest-member',customerId:'member',customer:{id:'member',name:'Hương'},isMe:!owner,readyAt:(!owner?state.ready:state.otherReady)?new Date().toISOString():null,items:items('guest',owner?1:state.qty)},
    ];
    return {id:'ready-room',inviteCode:'ready-fixture',name:'Đơn nhóm DOP Mart',status:state.status,expiresAt,createdAt:new Date().toISOString(),revision:state.revision,ownerId:'host',owner:{id:'host',name:'Thanh'},isOwner:owner,isMember:true,members,items:members.flatMap(m=>m.items),total:(state.qty+1)*product.price,itemCount:state.qty+1};
  };
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/group-orders/invite/ready-fixture'))return route.fulfill({json:snapshot()});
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
