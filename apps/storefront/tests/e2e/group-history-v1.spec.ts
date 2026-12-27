import {expect,test,type Page} from '@playwright/test';
const historyRow={id:'history-fixture',inviteCode:'history-code',name:'Nhóm đã giao QA',status:'ORDERED',isOwner:false,expiresAt:'2026-01-01T00:00:00Z',order:{id:'order-fixture',status:'completed',total:24000}};
const activeRow={id:'active-fixture',inviteCode:'active-code',name:'Nhóm đang mở QA',status:'OPEN',isOwner:true,memberCount:2};
async function fixture(page:Page){
 const state={historyError:false,activeError:false,history:[] as any[],active:[] as any[]};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
 await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/api/commerce/group-orders')return route.fulfill(state.historyError?{status:503,json:{}}:{json:state.history});
   if(path==='/api/commerce/group-orders/active')return route.fulfill(state.activeError?{status:503,json:{}}:{json:state.active});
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
