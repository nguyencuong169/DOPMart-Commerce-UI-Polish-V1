import { describe, expect, it } from 'vitest';
import type { CartItem, ProductUnit } from '../src/types';
import { PRODUCTS } from './fixtures/catalog';
import { pdpPairKey, pdpPairPick, pdpPairQuantity, readPdpPair, stillMatchesPdpPairPick, writePdpPair, type PdpPairAttempt } from '../src/utils/pdpPairRecovery';

const single:ProductUnit={id:'single',productId:PRODUCTS[0].id,name:'Gói',multiplier:1,price:12000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};
const pack:ProductUnit={...single,id:'pack',name:'Lốc 4',multiplier:4,price:44000,isDefault:false,sortOrder:1};
const product={...PRODUCTS[0],category:'snacks',inventory:{quantity:12},units:[single,pack]};
const companion={...PRODUCTS[1],category:'drinks',inventory:{quantity:10}};
function storage(){
  const rows=new Map<string,string>();
  return {getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>{rows.set(key,value);}};
}

describe('PDP pair recovery',()=>{
  it('revalidates exact package, price, seller and capacity',()=>{
    const picked=pdpPairPick(product,pack);
    const line:CartItem={id:product.id+':single',productId:product.id,unitId:'single',qty:9,stock:12,checked:true,unitMultiplier:1};
    expect(stillMatchesPdpPairPick(picked,[product],[])).toBe(true);
    expect(stillMatchesPdpPairPick(picked,[product],[line])).toBe(false);
    expect(stillMatchesPdpPairPick(picked,[{...product,units:[single]}],[])).toBe(false);
    expect(stillMatchesPdpPairPick(picked,[{...product,units:[single,{...pack,price:45000}]}],[])).toBe(false);
    expect(stillMatchesPdpPairPick(picked,[{...product,partnerStoreId:'seller-a'}],[])).toBe(false);
    expect(pdpPairQuantity(picked,[line])).toBe(0);
    expect(pdpPairQuantity(picked,[{...line,id:product.id+':pack',unitId:'pack',qty:2}])).toBe(2);
  });
  it('keeps exact attempted lines and original basket across reload and account isolation',()=>{
    const local=storage(),key=pdpPairKey('customer:one',product.id);
    const attempt:PdpPairAttempt={destination:'team-one',items:[pdpPairPick(product,pack),pdpPairPick(companion)]};
    attempt.items[0].state='confirmed';attempt.items[1].state='uncertain';
    writePdpPair(local,key,attempt);
    expect(readPdpPair(local,key,product.id)).toEqual(attempt);
    expect(readPdpPair(local,pdpPairKey('customer:two',product.id),product.id)).toBeNull();
    expect(readPdpPair(local,key,companion.id)).toBeNull();
    expect(()=>writePdpPair({...local,setItem:()=>{}},key,{...attempt,destination:'different'})).toThrow();
  });
});
