// Presentation only: price for exactly one advertised retail unit.
export type RetailLine = { name:string; quantity:number; unit:string; unitPrice:number };
export type PackRetailPrice = Pick<RetailLine,'unit'|'unitPrice'>;
export const validPackRetail = (price:PackRetailPrice|undefined|null):price is PackRetailPrice =>
  !!price && Number.isSafeInteger(price.unitPrice) && price.unitPrice>=0;
export const retailMoney=(price:number)=>new Intl.NumberFormat('vi-VN').format(price)+'đ';
export function retailDescription(lines:readonly RetailLine[]){
  return lines.filter(validPackRetail).map(l=>l.name+': '+retailMoney(l.unitPrice)+(l.unit?' / '+l.unit:'')).join('; ');
}
