import {describe,it,expect} from 'vitest';
import {PRODUCTS} from '../src/data/mockData';
import {resolveComboComponents,resolveComboComposition} from '../src/utils/comboComponents';

const sku=PRODUCTS.find(p=>p.category==='combo')!;
const items=PRODUCTS.filter(p=>p.category!=='combo').slice(0,2);
const definition={id:'separate-definition',name:sku.name,comboPrice:sku.price,items:items.map(p=>({productId:p.id,qty:1}))};

describe('catalog combo artwork composition',()=>{
  it('keys components by the purchasable product, not the definition',()=>{
    const map=resolveComboComponents(PRODUCTS,[definition]);
    expect(map.get(sku.id)).toEqual(items);
    expect(map.has(definition.id)).toBe(false);
  });
  it('matches a unique combo name when the price snapshot differs',()=>{
    expect(resolveComboComponents(PRODUCTS,[{...definition,comboPrice:sku.price+1000}]).get(sku.id)).toEqual(items);
  });
  it('does not infer composition from unmatched or ambiguous definitions',()=>{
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

it('retains component quantities and rejects invalid or duplicate rows',()=>{
  const lines=[{productId:items[0]!.id,qty:2},{productId:items[1]!.id,qty:3}];
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:lines}]).get(sku.id)?.map(line=>line.quantity)).toEqual([2,3]);
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:[{...lines[0]!,qty:0},lines[1]!]}]).size).toBe(0);
  expect(resolveComboComposition(PRODUCTS,[{...definition,items:[lines[0]!,lines[0]!]}]).size).toBe(0);
});

it('matches managed combo:<id> SKU to the API Combo.id and uses API composition over stale comboItems',()=>{
  const redBull=PRODUCTS.find(product=>product.name.toLowerCase().includes('red bull'))!;
  const coca=PRODUCTS.find(product=>product.name.toLowerCase().includes('coca-cola'))!;
  const offer={...sku,id:'combo:managed-id',name:'Nhức nách',comboItems:[{productId:coca.id,qty:1}]};
  const result=resolveComboComposition([...PRODUCTS,offer],[{
    id:'managed-id',name:'Nhức nách',comboPrice:offer.price+5000,
    items:[{productId:redBull.id,qty:1},{productId:coca.id,qty:1}],
    itemsResolved:[
      {productId:redBull.id,name:redBull.name,imagePath:'/uploads/products/red-bull.webp'},
      {productId:coca.id,name:coca.name,imagePath:'/uploads/products/coca.webp'},
    ],
  }]);
  const lines=result.get(offer.id)!;
  expect(lines.map(line=>line.product.id)).toEqual([redBull.id,coca.id]);
  expect(lines.map(line=>line.product.imagePath)).toEqual(['/uploads/products/red-bull.webp','/uploads/products/coca.webp']);
  
});

it('prefers an exact canonical ID even if another combo shares the name',()=>{
  const offer={...sku,id:'combo:stable-id',name:'Nhức nách'};
  const exact={...definition,id:'stable-id',name:'Nhức nách'};
  const other={...definition,id:'other-id',name:'Nhức nách'};
  expect(resolveComboComponents([...PRODUCTS,offer],[exact,other]).get(offer.id)).toEqual(items);
});


describe('combo artwork image path coverage',()=>{
  it.each([2,3,4])('resolves every component image for a %i-product combo',count=>{
    const selected=PRODUCTS.filter(p=>p.category!=='combo').slice(0,count);
    const offer={...sku,id:'combo:count-'+count,name:'Combo '+count,comboItems:[]};
    const definition={id:'count-'+count,name:offer.name,comboPrice:offer.price,items:selected.map(p=>({productId:p.id,qty:1})),itemsResolved:selected.map((p,index)=>({productId:p.id,imagePath:'/uploads/products/component-'+index+'.webp'}))};
    const lines=resolveComboComposition([...PRODUCTS,offer],[definition]).get(offer.id)!;
    expect(lines).toHaveLength(count);
    expect(lines.map(line=>line.product.imagePath)).toEqual(selected.map((_,index)=>'/uploads/products/component-'+index+'.webp'));
  });
  it('keeps the composition when one component has no image path and never invents a fallback',()=>{
    const selected=PRODUCTS.filter(p=>p.category!=='combo').slice(0,2);
    const offer={...sku,id:'combo:no-image',name:'Combo no image',comboItems:[]};
    const definition={id:'no-image',name:offer.name,comboPrice:offer.price,items:selected.map(p=>({productId:p.id,qty:1})),itemsResolved:[{productId:selected[0]!.id,imagePath:null},{productId:selected[1]!.id,imagePath:'/uploads/products/second.webp'}]};
    const lines=resolveComboComposition([...PRODUCTS,offer],[definition]).get(offer.id)!;
    expect(lines).toHaveLength(2);
    expect(lines[0]!.product.imagePath).toBeNull();
    expect(lines[1]!.product.imagePath).toBe('/uploads/products/second.webp');
  });
  it('does not fall back to stale catalog composition when a matched API definition has no items',()=>{
    const offer={...sku,id:'combo:empty-api-items',name:'Combo empty API',comboItems:[{productId:items[0]!.id,qty:1},{productId:items[1]!.id,qty:1}]};
    expect(resolveComboComposition([...PRODUCTS,offer],[{id:'empty-api-items',name:offer.name,comboPrice:offer.price,items:[]}]).has(offer.id)).toBe(false);
  });
  it('does not retain a stale catalog image when the authoritative API omits that component path',()=>{
    const selected=PRODUCTS.filter(p=>p.category!=='combo').slice(0,2);
    const offer={...sku,id:'combo:stale-image',name:'Combo stale',comboItems:[]};
    const definition={id:'stale-image',name:offer.name,comboPrice:offer.price,items:selected.map(p=>({productId:p.id,qty:1})),itemsResolved:[{productId:selected[1]!.id,imagePath:'/uploads/products/current.webp'}]};
    const catalogWithStalePath=PRODUCTS.map(p=>p.id===selected[0]!.id?{...p,imagePath:'/uploads/products/stale.webp'}:p);
    const lines=resolveComboComposition([...catalogWithStalePath,offer],[definition]).get(offer.id)!;
    expect(lines[0]!.product.imagePath).toBeNull();
    expect(lines[1]!.product.imagePath).toBe('/uploads/products/current.webp');
  });
});
