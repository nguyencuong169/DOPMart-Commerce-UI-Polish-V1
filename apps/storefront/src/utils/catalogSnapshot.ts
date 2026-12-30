import type { ServerCart } from '../services/customer';
import type { Category, Product, PartnerStorePublic } from '../types';

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string';
const nonempty = (value: unknown): value is string => text(value) && value.trim().length > 0;
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const money = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const optional = (value: unknown, valid: (value: unknown) => boolean) => value === undefined || value === null || valid(value);
const array = (value: unknown, valid: (value: unknown) => boolean) => value === undefined || Array.isArray(value) && value.every(valid);
const uniqueIds = (value: unknown) => !Array.isArray(value) || new Set(value.map(row=>row.id)).size === value.length;

function validStore(row: unknown): boolean {
  return record(row) && nonempty(row.id) && nonempty(row.name) &&
    typeof row.isOpenNow === 'boolean' &&
    optional(row.tagline,text) && optional(row.description,text) && optional(row.logoPath,text) &&
    optional(row.themeTone,text) && optional(row.status,text) && optional(row.availability,text);
}
export function validCatalogProduct(row: unknown): row is Product {
  if (!record(row) || !nonempty(row.id) || !nonempty(row.name) || !nonempty(row.category) || !money(row.price)) return false;
  return optional(row.oldPrice,money) && optional(row.imagePath,text) &&
    ['brand','unit','badge','desc','variantLabel','baseUnit','partnerStoreId','createdAt'].every(key=>optional(row[key],text)) &&
    optional(row.inventory, value=>record(value) && count(value.quantity) &&
      optional(value.availableQuantity,count) && optional(value.stockedQuantity,count)) &&
    optional(row.partnerStore,validStore) &&
    array(row.units, value=>record(value) && nonempty(value.id) && nonempty(value.name) &&
      count(value.multiplier) && value.multiplier>0 && money(value.price) &&
      optional(value.oldPrice,money) && optional(value.imagePath,text) &&
      optional(value.productId,id=>id===row.id) &&
      optional(value.sortOrder,count) && optional(value.isDefault,v=>typeof v==='boolean')) && uniqueIds(row.units) &&
    array(row.variants, value=>record(value) && nonempty(value.id) && nonempty(value.name) && money(value.price) &&
      optional(value.variantLabel,text) && optional(value.imagePath,text) && optional(value.stock,count)) && uniqueIds(row.variants) &&
    array(row.comboItems, value=>record(value) && nonempty(value.productId) && count(value.qty) && value.qty>0);
}
export function validCatalogSnapshot(rows: unknown): rows is Product[] {
  return Array.isArray(rows) && rows.every(validCatalogProduct) && uniqueIds(rows);
}
export function validPartnerSnapshot(rows: unknown): rows is PartnerStorePublic[] {
  return Array.isArray(rows) && rows.every(row=>validStore(row) && validCatalogSnapshot(row.previewProducts)) && uniqueIds(rows);
}

/** Validate before the request gate can cache a bad category response. */
export function validCategorySnapshot(rows: unknown): rows is Category[] {
  return Array.isArray(rows) && rows.every(row=>record(row) && nonempty(row.id) && nonempty(row.name) &&
    optional(row.icon,text) && optional(row.sortOrder,count)) && uniqueIds(rows);
}

/** An authenticated cart is also a source of public purchase-field updates.
 * Validate every line before applying *any* cart or catalog observation.
 * Older cart responses may omit their product snapshot; do not invent one.
 */
export function validServerCartSnapshot(rows: unknown): rows is ServerCart {
  if (!Array.isArray(rows)) return false;
  const keys=new Set<string>();
  return rows.every(row=>{
    if (!record(row) || !nonempty(row.productId) || !count(row.quantity) || row.quantity===0 ||
        !optional(row.unitId,text) || !optional(row.unitName,text) ||
        !optional(row.unitMultiplier,value=>count(value) && value>0) ||
        !optional(row.unitPrice,money) || !optional(row.availableUnitStock,count)) return false;
    if (row.product!==undefined && row.product!==null &&
        (!validCatalogProduct(row.product) || row.product.id!==row.productId ||
         !optional((row.product as Product & {active?:unknown}).active,value=>typeof value==='boolean'))) return false;
    const key=JSON.stringify([row.productId,row.unitId??'']);
    if(keys.has(key))return false;
    keys.add(key);
    return true;
  });
}
