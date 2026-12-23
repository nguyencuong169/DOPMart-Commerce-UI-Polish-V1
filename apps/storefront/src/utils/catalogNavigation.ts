import type { CatalogSource } from './v1SellerDisplay';

// All catalog navigation state is shareable in the URL, including the result page.
export interface CatalogFilters {
  category: string; quick: string; query: string; brand: string; store: string; source: CatalogSource;
  maxPrice: number; inStock: boolean; outOfStock: boolean; sort: string; page: number;
}
// Keep page boundaries stable as the responsive grid changes column count.
// V1 pages hold 24: full rows at 2, 3, 4 and 6 columns and one short card at 5
// (twelve left two cards alone at 5). Unit tests run without the build define.
const design = typeof __STOREFRONT_DESIGN__ === 'undefined' ? 'v1' : __STOREFRONT_DESIGN__;
export const PAGE_SIZE = design === 'v1' ? 24 : 12;
export const DEFAULT_FILTERS: CatalogFilters = {
  category:'all', quick:'all', query:'', brand:'', store:'', source:'all', maxPrice:0, inStock:false, outOfStock:false, sort:'popular', page:1,
};
const stringOf = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const integerOf = (value: unknown, fallback: number) => {
  const raw = stringOf(value);
  if (!/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
};
export function readCatalogQuery(query: Record<string, unknown>): CatalogFilters {
  const quick = stringOf(query.quick), sort = stringOf(query.sort), category = stringOf(query.category);
  const rawStore = stringOf(query.store).toLowerCase();
  const store = rawStore.length >= 2 && rawStore.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawStore) ? rawStore : '';
  // "Ưu đãi" is a filter, not a shelf category: older ?category=sale links open the sale filter.
  const legacySale = category === 'sale';
  return {
    category: legacySale ? 'all' : category || 'all',
    quick: legacySale ? 'sale' : ['new','sale','featured','best'].includes(quick) ? quick : 'all',
    query: stringOf(query.q).slice(0,120),
    brand: stringOf(query.brand),
    store,
    source: query.source === 'dop' || query.source === 'partner' ? query.source : 'all',
    maxPrice: integerOf(query.maxPrice,0),
    inStock: query.inStock === '1',
    outOfStock: query.inStock === '0',
    sort: ['new','price-asc','price-desc','discount-desc'].includes(sort) ? sort : 'popular',
    page: integerOf(query.page,1),
  };
}
export function writeCatalogQuery(filters: CatalogFilters): Record<string,string> {
  return {
    ...(filters.category !== 'all' ? {category:filters.category}:{}),
    ...(filters.quick !== 'all' ? {quick:filters.quick}:{}),
    ...(filters.query ? {q:filters.query}:{}),
    ...(filters.brand ? {brand:filters.brand}:{}),
    ...(filters.store ? {store:filters.store}:{}),
    ...(filters.source !== 'all' ? {source:filters.source}:{}),
    ...(filters.maxPrice ? {maxPrice:String(filters.maxPrice)}:{}),
    ...(filters.inStock ? {inStock:'1'}:filters.outOfStock?{inStock:'0'}:{}),
    ...(filters.sort !== 'popular' ? {sort:filters.sort}:{}),
    ...(filters.page > 1 ? {page:String(filters.page)}:{}),
  };
}
export function clampPage(page: number, total: number) {
  return Math.max(1,Math.min(total,Math.floor(page)||1));
}
export function pageWindow(page: number, total: number): (number|'before'|'after')[] {
  page = clampPage(page,total);
  if(total <= 5) return Array.from({length:total},(_,i)=>i+1);
  const from = Math.max(2,Math.min(page-1,total-3));
  const to = Math.min(total-1,from+2);
  return [1,...(from>2?['before' as const]:[]),...Array.from({length:to-from+1},(_,i)=>from+i),...(to<total-1?['after' as const]:[]),total];
}

/** Removing a search term must not silently remove price/category/stock/sort filters. */
export function clearCatalogSearch(query:Record<string,unknown>):Record<string,string> {
  return writeCatalogQuery({...readCatalogQuery(query),query:'',page:1});
}

/** Include custom deep-linked budgets even when they are not a preset. */
export function catalogPriceOptions(selected:number):number[] {
  return [...new Set([10000,15000,30000,50000,100000,...(selected>0?[selected]:[])])].sort((a,b)=>a-b);
}
