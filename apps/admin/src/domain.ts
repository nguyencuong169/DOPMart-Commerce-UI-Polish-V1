export interface AdminProductUnit { id?:string; name:string; multiplier:number; price:number; oldPrice?:number|null; imagePath?:string|null; isDefault?:boolean; sortOrder?:number }
export interface AdminProduct { id:string; name:string; category:string; price:number; costPrice?:number; costKnown?:boolean; stock:number; reservedQuantity?:number; availableStock?:number; target:number; selling:boolean; sku:string; active:boolean; oldPrice?:number|null; isNew?:boolean; isFeatured?:boolean; desc?:string; unit?:string; brand?:string; origin?:string; shelfLife?:string; calories?:string; sugar?:string; sodium?:string; protein?:string; badge?:string; imagePath?:string|null; imagePreviewUrl?:string; units?:AdminProductUnit[]; variantGroup?:string|null; variantLabel?:string|null; baseUnit?:string|null; partnerStoreId?:string|null; partnerStore?:{id:string;name:string;status:string;dailyHours?:string|null;themeTone?:string}|null }
export function validateProduct(p:AdminProduct):string { if(!p.name.trim()) return 'Nhập tên sản phẩm'; if(!p.category) return 'Chọn danh mục'; if(!Number.isSafeInteger(p.price)||p.price<0) return 'Giá không hợp lệ'; if(!Number.isSafeInteger(p.stock)||p.stock<0) return 'Tồn kho không hợp lệ'; return '' }
export function retailPriceFromCost(costPrice: number): number {
  if (!Number.isSafeInteger(costPrice) || costPrice < 0 || costPrice > 1_800_000_000) return 0;
  if (costPrice === 0) return 0;
  const rounded = Number(((BigInt(costPrice) * 115n + 5000n) / 10000n) * 100n);
  return rounded > 0 ? rounded : Math.ceil((costPrice * 115) / 100);
}
export function weightedAverageCost(oldQuantity: number, oldCost: number, addedQuantity: number, addedCost: number): number {
  const totalQuantity = oldQuantity + addedQuantity;
  if (totalQuantity <= 0) return 0;
  if (oldQuantity <= 0) return addedCost;
  const numerator = BigInt(oldQuantity) * BigInt(oldCost) + BigInt(addedQuantity) * BigInt(addedCost);
  return Number((numerator + BigInt(totalQuantity) / 2n) / BigInt(totalQuantity));
}
export function grossMarginPct(price: number, costPrice: number): number {
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(costPrice) || costPrice < 0) return 0;
  return Math.round(((price - costPrice) / price) * 1000) / 10;
}
export const money=(n:number)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(n);
