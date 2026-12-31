import {expect,test,type Page} from '@playwright/test';
const historyRow={id:'history-fixture',inviteCode:'history-code',name:'Nhóm đã giao QA',status:'ORDERED',isOwner:false,expiresAt:'2026-01-01T00:00:00Z',order:{id:'order-fixture',status:'completed',total:24000}};
const activeRow={id:'active-fixture',inviteCode:'active-code',name:'Nhóm đang mở QA',status:'OPEN',isOwner:true,memberCount:2};
async function fixture(page:Page){
 const state={historyError:false,activeError:false,history:[] as any[],active:[] as any[],current:null as any};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
 await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/api/commerce/group-orders')return route.fulfill(state.historyError?{status:503,json:{}}:{json:state.history});
   if(path==='/api/commerce/group-orders/active')return route.fulfill(state.activeError?{status:503,json:{}}:{json:state.active});
   if(path==='/api/commerce/group-orders/invite/active-code')return route.fulfill(state.current?{json:state.current}:{status:404,json:{}});
   if(path==='/api/commerce/profile')return route.fulfill({json:{id:'fixture-customer',name:'QA',email:'qa@example.test'}});
   return route.fulfill({json:[]});
 });
 return state;
}
test('V1 history-only outage is not an empty group list and retries successfully',async({page})=>{
 const state=await fixture(page);state.historyError=true;
 await page.goto('/group-orders?ui=v1');
 await expect(page.getByRole('heading',{name:'Nhóm của tôi'})).toBeVisible();
 await expect(page.getByText('Đang tải nhóm…')).toHaveCount(0);
 if(process.env.CAPTURE_HISTORY)await page.screenshot({path:'/tmp/08-history-'+process.env.CAPTURE_HISTORY+'.png',fullPage:true});
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toBeVisible();
 await expect(page.getByText('Chưa có nhóm đang hoạt động')).toHaveCount(0);
 state.historyError=false;state.history=[historyRow];
 await page.getByRole('button',{name:'Thử lại'}).click();
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('Nhóm đã giao QA');
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toHaveCount(0);
});
test('V1 retains successfully loaded active rooms if history fails',async({page})=>{
 const state=await fixture(page);state.historyError=true;state.active=[activeRow];
 await page.goto('/group-orders?ui=v1');
 await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toHaveAttribute('href',/group-order\/active-code/);
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toBeVisible();
 state.historyError=false;state.history=[historyRow];
 await page.getByRole('button',{name:'Thử lại'}).click();
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('Đã giao');
 await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toHaveCount(1);
});
test('V1 does not show retained history as a fresh result after a history-only outage',async({page})=>{
 const state=await fixture(page);state.history=[historyRow];
 await page.goto('/group-orders?ui=v1');
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('Nhóm đã giao QA');
 await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
 await expect(page).toHaveURL(/\/products/);
 state.historyError=true;
 await page.goBack();
 await expect(page).toHaveURL(/\/group-orders/);
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toBeVisible();
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('Nhóm đã giao QA');
 state.historyError=false;state.history=[];
 await page.getByRole('button',{name:'Thử lại'}).click();
 await expect(page.getByText('Chưa có nhóm đang hoạt động')).toBeVisible();
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toHaveCount(0);
});
test('V1 genuine empty success and active-only outage stay distinct',async({page})=>{
 const state=await fixture(page);
 await page.goto('/group-orders?ui=v1');
 await expect(page.getByText('Chưa có nhóm đang hoạt động')).toBeVisible();
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toHaveCount(0);
 if(process.env.CAPTURE_GROUP_HUB)await page.screenshot({path:'/tmp/group-empty-'+process.env.CAPTURE_GROUP_HUB+'.png',fullPage:true});
 await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
 await expect(page).toHaveURL(/\/products/);
 state.activeError=true;state.history=[historyRow];
 await page.goBack();
 await expect(page).toHaveURL(/\/group-orders/);
 await expect(page.getByText('Chưa tải được danh sách nhóm')).toBeVisible();
 await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('24.000đ');
 state.activeError=false;state.active=[activeRow];
 await page.getByRole('button',{name:'Thử lại'}).click();
 await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toBeVisible();
});
test('V1 terminal history overrides a stale active-list response and partial totals match receipt',async({page})=>{
 const state=await fixture(page);
 const mixed={...historyRow,name:'Nhóm hủy một phần QA',order:{...historyRow.order,total:24000,sellerOrders:[{status:'completed',total:12000},{status:'cancelled',total:12000}]}};
 state.history=[mixed,{...historyRow,id:'cancelled',name:'Nhóm đã hủy QA',order:{...historyRow.order,status:'cancelled'}}];
 state.active=[{...activeRow,id:mixed.id,inviteCode:mixed.inviteCode,name:mixed.name,status:'ORDERED'}];
 await page.goto('/group-orders?ui=v1');
 const part=page.getByRole('region',{name:'Lịch sử đơn nhóm'}).getByRole('link',{name:/Nhóm hủy một phần QA/});
 await expect(part).toContainText('12.000đ');
 await expect(part).not.toContainText('24.000đ');
 await expect(part).toContainText('Tổng phần đơn không hủy');
 await expect(page.getByText(mixed.name,{exact:true})).toHaveCount(1);
 const cancelled=page.getByRole('link',{name:/Nhóm đã hủy QA/});
 await expect(cancelled).toContainText('Giá trị trước khi hủy');
 await expect(cancelled).toContainText('24.000đ');
});

test('V1 group hub distinguishes offline cached list, locks retry and refreshes on reconnect',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const state=await fixture(page);state.active=[activeRow];
  await page.goto('/group-orders?ui=v1');
  await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByText('Mất kết nối mạng. Danh sách hiện có chưa được cập nhật.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Thử lại'})).toBeDisabled();
  const create=page.getByRole('button',{name:'Tạo nhóm',exact:true});
  await expect(create).toBeDisabled();
  // Compare the resolved common disabled token, not the in-progress CSS transition.
  const disabledBg=await create.evaluate(el=>{const probe=document.createElement('span');probe.style.background='var(--commerce-disabled-bg)';el.appendChild(probe);const color=getComputedStyle(probe).backgroundColor;probe.remove();return color;});
  await expect(create).toHaveCSS('background-color',disabledBg);
  if(process.env.CAPTURE_GROUP_OFFLINE)await page.screenshot({path:'/tmp/group-hub-offline-'+process.env.CAPTURE_GROUP_OFFLINE+'.png',animations:'disabled'});
  state.active=[];state.history=[historyRow];
  await page.context().setOffline(false);
  await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('Đã giao');
  await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toHaveCount(0);
});

test('V1 group creation and invite retain draft through offline and reconnect',async({page})=>{
  await fixture(page);
  await page.goto('/group-orders?ui=v1');
  const name=page.getByRole('textbox',{name:'Tên nhóm / dự án'});
  await name.fill('Nhóm QA có đồ ăn');
  await page.getByRole('button',{name:'Nhập mã mời'}).click();
  const invite=page.getByRole('textbox',{name:'Mã mời hoặc link nhóm'});
  await invite.fill('ready-fixture');
  await page.context().setOffline(true);
  await expect(page.getByRole('button',{name:'Tạo nhóm',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Vào nhóm',exact:true})).toBeDisabled();
  await expect(name).toHaveValue('Nhóm QA có đồ ăn');
  await expect(invite).toHaveValue('ready-fixture');
  await page.context().setOffline(false);
  await expect(page.getByRole('button',{name:'Tạo nhóm',exact:true})).toBeEnabled();
  await expect(page.getByRole('button',{name:'Vào nhóm',exact:true})).toBeEnabled();
  await expect(name).toHaveValue('Nhóm QA có đồ ăn');
  await expect(invite).toHaveValue('ready-fixture');
  await expect(page).toHaveURL(/group-orders/);
});

test('V1 group hub responsive hierarchy, active and history preview',async({page})=>{
  const state=await fixture(page);state.active=[activeRow];state.history=[historyRow];
  for(const width of [320,390,430,768,1366,1920]){
    await page.setViewportSize({width,height:width<768?844:900});
    await page.goto('/group-orders?ui=v1');
    const heading=page.getByRole('heading',{name:'Nhóm của tôi',exact:true});
    await expect(heading).toBeVisible();
    await expect(heading.locator('.dop-task-heading-icon')).toBeVisible();
    await expect(page.getByRole('textbox',{name:'Tên nhóm / dự án'})).toHaveCSS('font-weight','400');
    await expect(page.getByRole('link',{name:/Nhóm đang mở QA/})).toBeVisible();
    await expect(page.getByRole('region',{name:'Lịch sử đơn nhóm'})).toContainText('24.000đ');
    const workspace=page.locator('.v1-group-workspace');
    await expect(workspace.locator('.purchase-panel')).toHaveCount(0);
    await expect(workspace.locator('h1')).toHaveCount(1);
    if(width<768){
      const bounds=await workspace.boundingBox();
      expect(Math.abs(bounds!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds!.width-width)).toBeLessThanOrEqual(1);
    }
    const active=workspace.getByRole('region',{name:'Nhóm đang hoạt động'});
    const history=workspace.getByRole('region',{name:'Lịch sử đơn nhóm'});
    const create=workspace.getByRole('complementary',{name:'Tạo hoặc vào nhóm'});
    const [a,h,c]=await Promise.all([active.boundingBox(),history.boundingBox(),create.boundingBox()]);
    if(width>=1024){expect(c!.x).toBeGreaterThanOrEqual(a!.x+a!.width-1);expect(Math.abs(c!.y-a!.y)).toBeLessThanOrEqual(2);expect(Math.abs(h!.x-a!.x)).toBeLessThanOrEqual(2);}
    else{expect(c!.y).toBeGreaterThanOrEqual(a!.y+a!.height-1);expect(h!.y).toBeGreaterThanOrEqual(c!.y+c!.height-1);}
    const primary=create.getByRole('button',{name:'Tạo nhóm',exact:true});
    const name=page.getByRole('textbox',{name:'Tên nhóm / dự án'});
    const duration=create.getByRole('button',{name:/Thời gian mở nhóm/});
    await expect(duration).toHaveCSS('font-weight','400');
    await expect(create.locator('.dop-select-label')).toBeVisible();
    await expect(primary).toHaveClass(/dop-action-primary/);
    const list=await active.evaluate(el=>({row:el.querySelector('.v1-group-list-row')!.getBoundingClientRect().width,measure:parseFloat(getComputedStyle(el).getPropertyValue('--v1-checkout-summary-measure'))}));
    if(width>=1024)expect(list.row).toBeLessThanOrEqual(list.measure+2);
    const ghost=workspace.getByRole('link',{name:'Tiếp tục mua sắm'});
    const colors=await ghost.evaluate(el=>{const probe=document.createElement('span');probe.style.color='var(--cta-ghost-text)';el.appendChild(probe);const color=getComputedStyle(probe).color;probe.remove();return {actual:getComputedStyle(el).color,expected:color};});
    expect(colors.actual).toBe(colors.expected);
    const sizes=await create.evaluate(el=>{
      const form=el.querySelector('.cart-group-controls')!;
      const primary=el.querySelector('.cart-group-cta')!;
      const box=form.getBoundingClientRect();
      const btn=primary.getBoundingClientRect();
      const css=getComputedStyle(el);
      return {inside:box.width,button:btn.width,right:Math.abs(box.right-btn.right),measure:parseFloat(css.getPropertyValue('--v1-checkout-compact-measure'))};
    });
    expect(sizes.right).toBeLessThanOrEqual(2);
    if(width>=1024){expect(sizes.inside).toBeLessThanOrEqual(sizes.measure+2);expect(Math.abs(a!.width-c!.width)).toBeLessThanOrEqual(2);}
    if(width>=1200){const [n,d]=await Promise.all([name.boundingBox(),duration.boundingBox()]);expect(Math.abs(n!.y-d!.y)).toBeLessThanOrEqual(5);expect(n!.x+n!.width).toBeLessThanOrEqual(d!.x);}
    if(width>=768)expect(sizes.button).toBeLessThan(sizes.inside*.6);
    expect((await primary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if(process.env.CAPTURE_GROUP_HUB&&[390,1366,1920].includes(width))await page.screenshot({path:'/tmp/group-hub-'+process.env.CAPTURE_GROUP_HUB+'-'+width+'.png',fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});

test('V1 current group and history share one workspace without a second create panel', async({page})=>{
  const state=await fixture(page);
  state.active=[activeRow];state.history=[historyRow];
  state.current={...activeRow,isMember:true,revision:1,expiresAt:new Date(Date.now()+30*60000).toISOString(),
    members:[{id:'self',isMe:true,customerId:'fixture-customer',customer:{id:'fixture-customer',name:'QA'},readyAt:null,items:[]}],items:[],itemCount:0,total:0};
  await page.addInitScript(()=>localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'active-code',mode:'personal'})));
  for(const width of [390,1366]){
    await page.setViewportSize({width,height:900});
    await page.goto('/group-orders?ui=v1');
    const workspace=page.locator('.v1-group-workspace');
    const active=workspace.getByRole('region',{name:'Nhóm đang hoạt động'});
    const history=workspace.getByRole('region',{name:'Lịch sử đơn nhóm'});
    await expect(active.getByRole('link',{name:/Nhóm đang mở QA/})).toHaveCount(1);
    await expect(workspace.getByRole('complementary',{name:'Tạo hoặc vào nhóm'})).toHaveCount(0);
    await expect(active.getByRole('button',{name:'Mua cá nhân'})).toBeVisible();
    await expect(history.getByRole('link',{name:/Nhóm đã giao QA/})).toBeVisible();
    const [a,h]=await Promise.all([active.boundingBox(),history.boundingBox()]);
    if(width>=1024){expect(h!.x).toBeGreaterThanOrEqual(a!.x+a!.width-1);expect(Math.abs(h!.y-a!.y)).toBeLessThanOrEqual(2);}
    else expect(h!.y).toBeGreaterThanOrEqual(a!.y+a!.height-1);
    if(process.env.CAPTURE_GROUP_HUB)await page.screenshot({path:'/tmp/group-current-'+process.env.CAPTURE_GROUP_HUB+'-'+width+'.png',animations:'disabled',fullPage:true});
  }
});

test('V1 hub common fields display inline errors, focus and preserve their drafts',async({page})=>{
  await fixture(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/group-orders?ui=v1');
  const name=page.getByRole('textbox',{name:'Tên nhóm / dự án'});
  await page.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
  await expect(name).toBeFocused();
  expect((await page.locator('.v1-group-empty').boundingBox())!.height).toBeLessThan(120);
  await expect(name).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#cart-group-name-error')).toBeVisible();
  await name.fill('Team QA');
  await expect(name).not.toHaveAttribute('aria-invalid','true');
  await page.getByRole('button',{name:'Nhập mã mời'}).click();
  const invite=page.getByRole('textbox',{name:'Mã mời hoặc link nhóm'});
  await expect(invite).toBeFocused();
  await invite.fill('!');
  await page.getByRole('button',{name:'Vào nhóm',exact:true}).click();
  await expect(invite).toBeFocused();
  await expect(invite).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#cart-group-invite-error')).toBeVisible();
  await expect(name).toHaveValue('Team QA');
  if(process.env.CAPTURE_GROUP_HUB)await page.screenshot({path:'/tmp/group-invalid-'+process.env.CAPTURE_GROUP_HUB+'.png',animations:'disabled',fullPage:true});
  await invite.fill('ready-fixture');
  await expect(invite).not.toHaveAttribute('aria-invalid','true');
  await invite.press('Escape');
  await expect(page.getByRole('button',{name:'Nhập mã mời'})).toBeFocused();
});
