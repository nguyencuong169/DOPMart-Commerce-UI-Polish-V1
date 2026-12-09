export type ViewName = 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp';
export interface Product { id:string; name:string; price:number; oldPrice:number|null; category:string; imagePath?:string|null; badge:string; isNew:boolean; isFeatured:boolean; desc:string; unit:string; brand:string; origin:string; shelfLife:string; calories:string; sugar:string; sodium:string; protein:string; stock?: number }
export interface CartItem { id:string; qty:number; checked:boolean; stock:number }
