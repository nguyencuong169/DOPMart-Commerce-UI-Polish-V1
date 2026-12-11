export type ViewName = 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp';
export interface Category { id:string; name:string; icon?:string; sortOrder?:number }
export interface ProductUnit { id:string; name:string; conversionRate:number; price:number; isBaseUnit:boolean; isSellable:boolean; isPurchasable:boolean; active:boolean }
export interface Product { units?:ProductUnit[];  imagePath?:string|null; comboItems?:{productId:string;qty:number}[]; inventory?:{quantity:number;availableQuantity?:number}|null; id:string; name:string; price:number; oldPrice:number|null; category:string;  badge:string; isNew:boolean; isFeatured:boolean; desc:string; unit:string; brand:string; origin:string; shelfLife:string; calories:string; sugar:string; sodium:string; protein:string }
export interface CartItem { id:string; productId?:string; unitId?:string|null; unitName?:string; unitPrice?:number; conversionRate?:number; cartItemId?:string; qty:number; checked:boolean; stock:number; product?: Product }
export interface Coupon { code:string; amount:number }
export interface UserProfile { name:string; phone:string; email:string; dob:string; tier:string; points:number }
export interface Address { id:string; label:string; detail:string; isDefault:boolean; type:string; recipient?:string; phone?:string }
