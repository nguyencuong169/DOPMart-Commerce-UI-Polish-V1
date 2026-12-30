import type { ComboDefinition } from './comboComponents';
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
    array(row.comboItems, value=>record(value) && nonempty(value.productId) && count(value.qty) && value.qty>0) &&
    (row.comboPurchase===undefined || record(row.comboPurchase) && typeof row.comboPurchase.signature==='string' &&
      /^[a-f0-9]{64}$/.test(row.comboPurchase.signature) && Array.isArray(row.comboPurchase.components) &&
      row.comboPurchase.components.length>=2 && row.comboPurchase.components.length<=100 &&
      new Set(row.comboPurchase.components.map(p=>p?.productId)).size===row.comboPurchase.components.length &&
      row.comboPurchase.components.every(p=>record(p)&&nonempty(p.productId)&&count(p.qty)&&p.qty>0&&
        text(p.unitId)&&count(p.multiplier)&&p.multiplier>0&&text(p.name)&&text(p.unitName)&&
        money(p.unitPrice)&&money(p.lineNet)&&count(p.availableBase)));
}
export function validCatalogSnapshot(rows: unknown): rows is Product[] {
  return Array.isArray(rows) && rows.every(validCatalogProduct) && uniqueIds(rows);
}
export function validPartnerSnapshot(rows: unknown): rows is PartnerStorePublic[] {
  return Array.isArray(rows) && rows.every(row=>validStore(row) && validCatalogSnapshot(row.previewProducts)) && uniqueIds(rows);
}

// The public combo endpoint provides a positive integer price and canonical
// component IDs. Reject ambiguous or malformed responses before they can be
// cached as verified purchase data; missing images are legal.
export function validComboSnapshot(rows: unknown): rows is ComboDefinition[] {
  if (!Array.isArray(rows)) return false;
  const ids=new Set<string>();
  for (const row of rows) {
    if (!record(row) || !nonempty(row.id) || !nonempty(row.name) ||
        !count(row.comboPrice) || row.comboPrice===0 || row.comboPrice>2_000_000_000 ||
        (row.offerSignature!==undefined && (typeof row.offerSignature!=='string'||!/^[a-f0-9]{64}$/.test(row.offerSignature))) ||
        (row.isActive!==undefined && typeof row.isActive!=='boolean') ||
        (row.status!==undefined && row.status!=='active' && row.status!=='paused') ||
        !Array.isArray(row.items) || row.items.length<2 || row.items.length>100) return false;
    const key=row.id.startsWith('combo:')?row.id.slice(6):row.id;
    if (!key || ids.has(key)) return false;
    ids.add(key);
    const parts=new Map<string,number>();
    for (const item of row.items) {
      if (!record(item) || !nonempty(item.productId) || parts.has(item.productId) ||
          !count(item.qty) || item.qty===0 || item.qty>99) return false;
      parts.set(item.productId,item.qty);
    }
    if (row.itemsResolved!==undefined) {
      if (!Array.isArray(row.itemsResolved) || row.itemsResolved.length!==parts.size) return false;
      const resolved=new Set<string>();
      for (const item of row.itemsResolved) {
        if (!record(item) || !nonempty(item.productId) || !parts.has(item.productId) ||
            resolved.has(item.productId) || !optional(item.imagePath,text) ||
            !optional(item.name,text) || (item.qty!==undefined && item.qty!==parts.get(item.productId))) return false;
        resolved.add(item.productId);
      }
    }
  }
  return true;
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
