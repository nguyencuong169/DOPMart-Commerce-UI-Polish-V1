export type ViewName = 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp';
export interface Product { inventory?:{quantity:number}|null; id:string; name:string; price:number; oldPrice:number|null; category:string; artType:string; badge:string; isNew:boolean; isFeatured:boolean; desc:string; unit:string; brand:string; origin:string; shelfLife:string; calories:string; sugar:string; sodium:string; protein:string }
export interface CartItem { id:string; qty:number; checked:boolean; stock:number }
