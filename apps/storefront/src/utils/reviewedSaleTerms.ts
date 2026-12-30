import type { Product } from '../types';

type SaleProduct = Pick<Product,'id'|'name'|'unit'|'price'|'oldPrice'|'partnerStoreId'|'partnerStore'|'units'> & {active?:boolean};

// Use exactly the advertised sale unit (never another pack's oldPrice).
// These are review conditions, not trusted prices or inventory reservations.
export function reviewedSaleTerms(product:SaleProduct|undefined,unitId=''):string|undefined {
  if(!product||product.active===false||product.partnerStore?.isOpenNow===false)return;
  const unit=unitId?product.units?.find(u=>u.id===unitId):product.units?.find(u=>u.isDefault)??product.units?.find(u=>u.multiplier===1);
  if(unitId&&!unit)return;
  return JSON.stringify([product.id,product.name,product.partnerStoreId??product.partnerStore?.id??null,
    unit?.id??'',unit?.name??product.unit,unit?.multiplier??1,unit?.price??product.price,
    unit?unit.oldPrice??null:product.oldPrice??null]);
}

// Group GET decorates the item with the selected unit rather than all units.
export function observedGroupSaleTerms(row:{productId:string;unitId?:string;resolvedUnitId?:string;unitMultiplier?:number|null;product?:Partial<SaleProduct>}|undefined):string|undefined {
  const p=row?.product;
  if(!row||!p||p.active===false||p.partnerStore?.isOpenNow===false||typeof p.name!=='string'||typeof p.unit!=='string'||!Number.isSafeInteger(p.price)||!Number.isSafeInteger(row.unitMultiplier))return;
  return JSON.stringify([row.productId,p.name,p.partnerStoreId??p.partnerStore?.id??null,row.resolvedUnitId??row.unitId??'',p.unit,row.unitMultiplier,p.price,p.oldPrice??null]);
}

/** Cart rows carry selected-unit prices and full unit data. Never use the
 * catalogue fallback to certify the terms of an uncertain server write. */
export function observedPersonalSaleTerms(product:SaleProduct|undefined|null,row:{unitId?:string;unitPrice?:number;unitName?:string;unitMultiplier?:number}):string|undefined {
  if(!product)return;
  const terms=reviewedSaleTerms(product,row.unitId);
  if(!terms)return;
  const [, , , , name,multiplier,price,oldPrice]=JSON.parse(terms);
  if(product.price!==price||(product.oldPrice??null)!==oldPrice||
     (row.unitPrice!==undefined&&row.unitPrice!==price)||(row.unitName!==undefined&&row.unitName!==name)||
     (row.unitMultiplier!==undefined&&row.unitMultiplier!==multiplier))return;
  return terms;
}
