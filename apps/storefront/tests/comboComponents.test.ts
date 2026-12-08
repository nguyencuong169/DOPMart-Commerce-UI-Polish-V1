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
      {productId:redBull.id,name:redBull.name,imageData:'data:image/png;base64,UkVEQlVMTA==',artType:redBull.artType},
      {productId:coca.id,name:coca.name,imageData:'data:image/png;base64,Q09DQQ==',artType:coca.artType},
    ],
  }]);
  const lines=result.get(offer.id)!;
  expect(lines.map(line=>line.product.id)).toEqual([redBull.id,coca.id]);
  expect(lines.map(line=>line.product.imageData)).toEqual(['data:image/png;base64,UkVEQlVMTA==','data:image/png;base64,Q09DQQ==']);
  expect(lines.map(line=>line.product.artType)).toEqual([redBull.artType,coca.artType]);
});

it('prefers an exact canonical ID even if another combo shares the name',()=>{
  const offer={...sku,id:'combo:stable-id',name:'Nhức nách'};
  const exact={...definition,id:'stable-id',name:'Nhức nách'};
  const other={...definition,id:'other-id',name:'Nhức nách'};
  expect(resolveComboComponents([...PRODUCTS,offer],[exact,other]).get(offer.id)).toEqual(items);
});
