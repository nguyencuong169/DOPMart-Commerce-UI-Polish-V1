import type { Product } from '../types';
export function validateProducts(value: unknown): Product[] {
 if (!Array.isArray(value)) throw new Error('Danh mục sản phẩm trống hoặc không hợp lệ');
 const ids = new Set<string>();
 const strings = ['id','name','category','artType','badge','desc','unit','brand','origin','shelfLife','calories','sugar','sodium','protein'] as const;
 for (const item of value) {
  if (!item || strings.some(k => typeof item[k] !== 'string') || !item.id || ids.has(item.id) || !Number.isFinite(item.price) || item.price < 0 || (item.oldPrice !== null && (!Number.isFinite(item.oldPrice) || item.oldPrice < 0)) || typeof item.isNew !== 'boolean' || typeof item.isFeatured !== 'boolean') throw new Error('Dữ liệu sản phẩm không hợp lệ');
  ids.add(item.id);
 }
 return value as Product[];
}
