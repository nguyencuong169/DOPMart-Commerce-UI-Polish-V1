export type SaleUnit = { id:string; multiplier:number; name:string; price:number; isDefault?:boolean; imagePath?:string|null; oldPrice?:number|null };
export type SellableProduct = { unit?:string|null; price:number; imagePath?:string|null; units?:SaleUnit[] };

export function defaultSaleUnit(product:SellableProduct) {
  return product.units?.find(u=>u.isDefault) ?? product.units?.find(u=>u.multiplier===1);
}

// Missing means the default advertised sale unit; explicit IDs must never be silently converted.
export function resolveSaleUnit(product:SellableProduct,unitId='') {
  const selected=unitId?product.units?.find(u=>u.id===unitId):defaultSaleUnit(product);
  if(unitId&&!selected)return null;
  return selected
    ? {id:selected.id,name:selected.name,price:selected.price,multiplier:selected.multiplier,imagePath:selected.imagePath,oldPrice:selected.oldPrice}
    : {id:'',name:product.unit??'',price:product.price,multiplier:1,imagePath:product.imagePath,oldPrice:undefined};
}

export const lineIdentity=(productId:string,unitId?:string|null)=>JSON.stringify([productId,unitId||'']);
