import {fileURLToPath} from 'node:url';
import {expect,type Page} from '@playwright/test';

export const guestPartner={id:'fixture-partner',name:'Gian hàng QA',selfFulfilled:true,isOpenNow:true};
export const targets=[
 {version:'v1',origin:process.env.DOP_GUEST_V1_ORIGIN??''},
 {version:'v3',origin:process.env.DOP_GUEST_V3_ORIGIN??''},
 ...(process.env.DOP_GUEST_V43_ORIGIN?[{version:'v43',origin:process.env.DOP_GUEST_V43_ORIGIN}]:[]),
];

export async function enter(page:Page,version:string,origin:string){
 if(version==='v43'){
   await page.route('**/uploads/content/v43-reference-bottles.webp',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/uploads/content/v43-reference-bottles.webp',import.meta.url))}));
 }
 await page.goto(origin+(version==='v43'?'/#nhan-hang':'/checkout?ui='+version));
 if(version!=='v43')await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
 await expect(page.getByRole('heading',{name:version==='v1'?'Đặt hàng nhanh':'Không cần tài khoản'})).toBeVisible();
}
