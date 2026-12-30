export type ViewName = 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp';
export interface Category { id:string; name:string; icon?:string; sortOrder?:number }

export type PartnerStoreTone = 'orange' | 'navy' | 'green' | 'purple' | 'community';
export type PartnerStoreAvailability = 'open' | 'paused' | 'outside_hours' | 'archived' | 'pending';

export interface PartnerStoreSummary {
  id: string;
  name: string;
  tagline: string;
  description: string;
  ownerName: string;
  contactInfo: string;
  themeTone: PartnerStoreTone;
  status: string;
  dailyHours: string | null;
  sortOrder: number;
  availability: PartnerStoreAvailability;
  isOpenNow: boolean;
  voucherEligible?: boolean;
  selfFulfilled?: boolean;
  logoPath?: string | null;
}

export interface PartnerStorePublic extends PartnerStoreSummary {
  activeProductCount: number;
  inStockProductCount: number;
  availableProductCount: number;
  previewProducts: Product[];
}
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
export interface ComboPurchaseTerms {
  signature: string;
  components: {productId:string;qty:number;unitId:string;multiplier:number;name:string;unitName:string;unitPrice:number;lineNet:number;availableBase:number}[];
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
  createdAt?: string;
  homeShelf?: 'new' | 'sale' | 'best' | null;
  bestSellerRank?: number | null;
  /** Real 30-day sales rank (1 = best), independent of which home shelf the product sits on. */
  salesRank?: number | null;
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
  comboItems?: { productId: string; qty: number; lineNet?:number }[];
  comboPurchase?: ComboPurchaseTerms;
  inventory?: { quantity: number; availableQuantity?: number; stockedQuantity?: number } | null;
  partnerStoreId?: string | null;
  partnerStore?: PartnerStoreSummary | null;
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
  /** Review evidence only from a verified server cart response, never a cached product. */
  observedSaleTerms?: string;
  observedComboSignature?: string;
}
export interface Coupon { code:string; amount:number }
export interface UserProfile { name:string; phone:string; email:string; dob:string; tier:string; points:number }
export interface Address { id:string; label:string; detail:string; isDefault:boolean; type:string; recipient?:string; phone?:string }
