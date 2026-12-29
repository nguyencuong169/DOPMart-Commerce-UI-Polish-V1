import { expect, test, type Page } from '@playwright/test';

type Phase = 'OPEN' | 'LOCKED' | 'CANCELLED' | 'EXPIRED' | 'ORDERED';
async function roomFixture(page: Page, status: Phase = 'OPEN', member = false, owner = false) {
  const state = {status, member, owner, revision: 1, failJoin: false, joins: 0, cancels: 0};
  const expiresAt = new Date(Date.now() + 28 * 60 * 1000).toISOString();
  const reader = () => ({
    id:'fixture-room',inviteCode:'fixture-invite',name:'Đơn nhóm DOP Mart',status:state.status,expiresAt,
    createdAt: new Date().toISOString(),revision:state.revision,ownerId:'host',
    owner:{id:'host',name:'Thanh'},isMember:state.member,isOwner:state.owner,
    members:state.member ? [{id:'member',customerId:state.owner?'host':'guest',isMe:true,
      customer:{id:state.owner?'host':'guest',name:state.owner?'Thanh':'Khách mời'},items:[],readyAt:null}] : [],
    items:[],total:0,itemCount:0,order:null,
  });
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token','fixture-customer'));
  await page.route('**/api/**',async route => {
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/group-orders/invite/fixture-invite')) return route.fulfill({json:reader()});
    if(path.endsWith('/group-orders/join')) {
      state.joins++;
      if(state.failJoin) return route.fulfill({status:503,json:{message:'Unavailable'}});
      state.member=true;state.revision++;
      return route.fulfill({json:reader()});
    }
    if(path.endsWith('/group-orders/fixture-room/cancel')) {
      state.cancels++;state.status='CANCELLED';state.revision++;
      return route.fulfill({json:reader()});
    }
    if(path.endsWith('/commerce/profile')) return route.fulfill({json:{id:owner?'host':'guest',name:owner?'Thanh':'Khách mời',email:'fixture@example.test'}});
    return route.fulfill({json:[]});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  return state;
}

for (const width of [320,390,1440]) {
  test(`V1 invitation and cancelled state at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:width<700?844:900});
    const state=await roomFixture(page);
    await page.goto('/group-order/fixture-invite?ui=v1');
    const join = page.getByRole('button',{name:'Tham gia nhóm',exact:true});
    await expect(join).toBeVisible();
    const card=page.getByTestId('group-invite-state');
    await expect(card.getByRole('heading',{name:'Thanh mời bạn tham gia'})).toBeVisible();
    expect((await card.boundingBox())!.width).toBeLessThanOrEqual(560);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(process.env.CAPTURE_GROUP_INVITE && width!==320) await page.screenshot({path:`/tmp/group-invite-after-${width}.png`});
    state.failJoin=true;
    await join.click();
    await expect(card.getByRole('alert')).toContainText('Chưa thể tham gia');
    expect(state.joins).toBe(1);
    state.failJoin=false;
    await join.click();
    await expect(page.getByRole('region',{name:'Giỏ hàng của bạn'})).toBeVisible();
    expect(state.joins).toBe(2);
    state.status='CANCELLED';state.revision++;
    // Poll/reconnect updates the existing screen without a reload.
    await expect(card.getByRole('heading',{name:'Nhóm đã hủy'})).toBeVisible({timeout:15000});
    await expect(card).toContainText('Không có đơn hàng được tạo');
    await expect(page.getByRole('region',{name:'Giỏ hàng của bạn'})).toHaveCount(0);
    await expect(join).toHaveCount(0);
    await expect(card.getByRole('link',{name:'Tiếp tục mua sắm'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    // Capture the same non-member state as the before image.
    state.member=false;state.revision++;await page.reload();
    await expect(card.getByRole('heading',{name:'Nhóm đã bị hủy'})).toBeVisible();
    if(process.env.CAPTURE_GROUP_INVITE && width!==320) await page.screenshot({path:`/tmp/group-cancel-after-${width}.png`});
    await card.getByRole('link',{name:'Về Nhóm của tôi'}).click();
    await expect(page).toHaveURL(/\/group-orders#cart-group-order$/);
  });
}

test('V1 owner cancellation acknowledges success in a native dialog before home',async ({page})=>{
  const state=await roomFixture(page,'OPEN',true,true);
  await page.goto('/group-order/fixture-invite?ui=v1');
  await page.getByRole('button',{name:'Hủy nhóm',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Xác nhận hủy nhóm'})).toBeVisible();
  await page.getByRole('button',{name:'Giữ nhóm',exact:true}).click();
  expect(state.cancels).toBe(0);
  await page.getByRole('button',{name:'Hủy nhóm',exact:true}).click();
  await page.getByRole('button',{name:'Xác nhận hủy nhóm',exact:true}).click();
  const result=page.getByRole('dialog',{name:'Nhóm đã hủy'}); await expect(result).toBeVisible();
  await expect(page.getByTestId('group-invite-state')).toHaveCount(0);
  expect(state.cancels).toBe(1);
  await expect(page.getByRole('button',{name:'Xác nhận hủy nhóm',exact:true})).toHaveCount(0);
  await result.getByRole('button',{name:'OK, về trang chủ'}).click();
  await expect(page).toHaveURL(/\/(?:\?ui=v1)?$/);
});

for(const [status,title] of [['EXPIRED','Lời mời đã hết hạn'],['LOCKED','Nhóm đã chốt món'],['ORDERED','Nhóm đã đặt hàng']] as const) {
  test(`V1 non-member sees correct ${status} state`,async({page})=>{
    const state=await roomFixture(page,status);
    await page.goto('/group-order/fixture-invite?ui=v1');
    await expect(page.getByTestId('group-invite-state').getByRole('heading',{name:title})).toBeVisible();
    await expect(page.getByRole('button',{name:'Tham gia nhóm',exact:true})).toHaveCount(0);
    expect(state.joins).toBe(0);
  });
}
