import type { Page } from '@playwright/test';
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
