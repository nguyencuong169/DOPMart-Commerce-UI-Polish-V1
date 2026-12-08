import {describe,it,expect} from 'vitest';
import {PRODUCTS} from '../src/data/mockData';
import {resolveComboComponents} from '../src/utils/comboComponents';

const sku=PRODUCTS.find(p=>p.category==='combo')!;
const items=PRODUCTS.filter(p=>p.category!=='combo').slice(0,2);
const definition={id:'separate-definition',name:sku.name,comboPrice:sku.price,items:items.map(p=>({productId:p.id,qty:1}))};
describe('V2.23 catalog-backed combo artwork',()=>{
  it('keys components by the real purchasable product, not the definition',()=>{
    const map=resolveComboComponents(PRODUCTS,[definition]);
    expect(map.get(sku.id)).toEqual(items);
    expect(map.has(definition.id)).toBe(false);
  });
  it('matches a unique combo name even when the catalog SKU price snapshot differs',()=>{
    const map=resolveComboComponents(PRODUCTS,[{...definition,comboPrice:sku.price+1000}]);
    expect(map.get(sku.id)).toEqual(items);
  });
  it('does not introduce unmatched or ambiguous combo offers',()=>{
    expect(resolveComboComponents(PRODUCTS,[{...definition,name:'Other combo'}]).size).toBe(0);
    expect(resolveComboComponents(PRODUCTS,[definition,{...definition,id:'duplicate'}]).size).toBe(0);
    expect(resolveComboComponents(PRODUCTS,[{...definition,isActive:false}]).size).toBe(0);
    expect(resolveComboComponents(PRODUCTS,[{...definition,items:[definition.items[0]!,{productId:'unknown',qty:1}]}]).size).toBe(0);
  });
  it('preserves mock catalog combos when no definitions are available',()=>{
    expect(PRODUCTS.filter(p=>p.category==='combo')).toHaveLength(4);
    expect(resolveComboComponents(PRODUCTS,[]).size).toBe(0);
  });
});

import {resolveComboComposition} from '../src/utils/comboComponents';
it('retains actual component quantities and rejects invalid or duplicate rows',()=>{
  const lines=[{productId:items[0]!.id,qty:2},{productId:items[1]!.id,qty:3}];
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:lines}]).get(sku.id)?.map(line=>line.quantity)).toEqual([2,3]);
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:[{...lines[0]!,qty:0},lines[1]!]}]).size).toBe(0);
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:[lines[0]!,lines[0]!]}]).size).toBe(0);
});

it('uses server composition for the canonical managed offer without name matching',()=>{
 const offer={...sku,id:'combo:admin-id',name:'New admin offer',comboItems:[{productId:items[0]!.id,qty:2},{productId:items[1]!.id,qty:1}]};
 const result=resolveComboComposition([...PRODUCTS,offer],[]);
 expect(result.get(offer.id)?.map(x=>[x.product.id,x.quantity])).toEqual([[items[0]!.id,2],[items[1]!.id,1]]);
});

it('keeps current API image paths on combo component products',()=>{
 const path='/uploads/products/0123456789abcdef0123456789abcdef/current.webp';
 const component={...items[0]!,imagePath:path};
 const rows=PRODUCTS.map(p=>p.id===component.id?component:p);
 const offer={...sku,id:'combo:image-path',name:'Path-backed combo',comboItems:[{productId:component.id,qty:1},{productId:items[1]!.id,qty:1}]};
 const resolved=resolveComboComposition([...rows,offer],[]);
 expect(resolved.get(offer.id)?.[0]?.product.imagePath).toBe(path);
});

it('uses both current API image paths when catalog cache and price snapshot are stale',()=>{
 const first=items[0]!,second=items[1]!;
 const staleProducts=PRODUCTS.map(p=>p.id===first.id?{...p,imagePath:null}:p.id===second.id?{...p,imagePath:null}:p);
 const firstPath='/uploads/products/redbull/current.webp';
 const secondPath='/uploads/products/coca/current.webp';
 const offer={...sku,id:'combo:resolved-images',name:'Resolved image combo',comboItems:[{productId:first.id,qty:1},{productId:second.id,qty:1}]};
 const resolved=resolveComboComposition([...staleProducts,offer],[{
   id:'resolved-images',name:offer.name,comboPrice:offer.price+1000,
   items:[{productId:first.id,qty:1},{productId:second.id,qty:1}],
   itemsResolved:[
     {productId:first.id,name:first.name,imagePath:firstPath},
     {productId:second.id,name:second.name,imagePath:secondPath},
   ],
 }]);
 expect(resolved.get(offer.id)?.map(line=>line.product.imagePath)).toEqual([firstPath,secondPath]);
});
