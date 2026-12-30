import { BadRequestException, ConflictException } from '@nestjs/common';
import { resolveSaleUnit, type SellableProduct } from './sale-unit';

type ReviewedProduct=SellableProduct & {id:string;name:string;oldPrice?:number|null;partnerStoreId?:string|null};

/** The client supplies the exact displayed terms, never an authoritative price.
 * Existing clients may omit them; Catalog V1 sends them on every ordinary increase. */
export function assertReviewedSale(product:ReviewedProduct|undefined|null,unitId:string,supplied:unknown) {
  if(supplied===undefined)return;
  if(typeof supplied!=='string'||supplied.length>4096)throw new BadRequestException('Invalid sale offer terms');
  let parsed:unknown;
  try{parsed=JSON.parse(supplied);}catch{throw new BadRequestException('Invalid sale offer terms');}
  if(!Array.isArray(parsed)||parsed.length!==8||typeof parsed[0]!=='string'||typeof parsed[1]!=='string'||
    (parsed[2]!==null&&typeof parsed[2]!=='string')||typeof parsed[3]!=='string'||typeof parsed[4]!=='string'||
    !Number.isSafeInteger(parsed[5])||parsed[5]<1||!Number.isSafeInteger(parsed[6])||parsed[6]<0||
    (parsed[7]!==null&&(!Number.isSafeInteger(parsed[7])||parsed[7]<0)))throw new BadRequestException('Invalid sale offer terms');
  const unit=product?resolveSaleUnit(product,unitId):null;
  const current=product&&unit?JSON.stringify([product.id,product.name,product.partnerStoreId??null,
    unit.id,unit.name,unit.multiplier,unit.price,unit.id?unit.oldPrice??null:product.oldPrice??null]):undefined;
  if(supplied!==current)throw new ConflictException({code:'SALE_OFFER_CHANGED',message:'Giá hoặc quy cách sản phẩm vừa thay đổi. Kiểm tra lại trước khi thêm.'});
}
