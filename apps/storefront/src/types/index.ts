export type ViewName = 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp';
export interface Category { id:string; name:string; icon?:string; sortOrder?:number }
export interface ProductUnit {
  id: string;
  productId: string;
  name: string;
  multiplier: number;
  price: number;
  oldPrice: number | null;
  imagePath: string | null;
  isDefault: boolean;
  sortOrder: number;
}
export interface ProductVariantSibling {
  id: string;
  name: string;
  variantLabel: string | null;
  price: number;
  imagePath: string | null;
  stock: number;
}
export interface Product {
  id: string;
  name: string;
  price: number;
  oldPrice: number | null;
  category: string;
  badge: string;
  isNew: boolean;
  isFeatured: boolean;
  homeShelf?: 'new' | 'sale' | 'best' | null;
  bestSellerRank?: number | null;
  desc: string;
  unit: string;
  brand: string;
  origin: string;
  shelfLife: string;
  calories: string;
  sugar: string;
  sodium: string;
  protein: string;
  imagePath?: string | null;
  comboItems?: { productId: string; qty: number }[];
  inventory?: { quantity: number; availableQuantity?: number } | null;
  variantGroup?: string | null;
  variantLabel?: string | null;
  baseUnit?: string | null;
  units?: ProductUnit[];
  variants?: ProductVariantSibling[];
}
export interface CartItem {
  id: string;
  productId?: string;
  unitId?: string;
  unitName?: string;
  unitMultiplier?: number;
  unitPrice?: number;
  qty: number;
  checked: boolean;
  stock: number;
  product?: Product;
}
export interface Coupon { code:string; amount:number }
export interface UserProfile { name:string; phone:string; email:string; dob:string; tier:string; points:number }
export interface Address { id:string; label:string; detail:string; isDefault:boolean; type:string; recipient?:string; phone?:string }
