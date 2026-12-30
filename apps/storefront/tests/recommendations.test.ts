import {describe,it,expect} from 'vitest';
import {recommendations,resolveRecent,availableQuantity} from '../src/utils/recommendations';
import {PRODUCTS} from './fixtures/catalog';
const p=(id:string)=>PRODUCTS.find(p=>p.id===id)!;
describe('Smart Commerce recommendations',()=>{
  it('pairs noodles with available complementary categories and excludes cart items',()=>{
    const rows=products();
    function products(){return PRODUCTS.map(x=>x.id==='p12'?{...x,inventory:{quantity:0}}:x);}
    const result=recommendations(rows,{mode:'pair',anchor:[p('p5')],cart:[{id:'p1',qty:1,stock:99,checked:true}],limit:4});
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].category).toBe('drinks');
    expect(result.every(x=>['drinks','snacks','dry'].includes(x.category)&&!['p1','p5','p12'].includes(x.id))).toBe(true);
    expect(new Set(result.map(x=>x.category)).size).toBeGreaterThan(1);
  });
  it('prioritizes viewed and wishlist categories, excludes repeated products',()=>{
    const rows=recommendations(PRODUCTS,{mode:'personal',viewed:['p2'],wishlist:['p15'],limit:4});
    expect(rows[0].category).toBe('snacks');
    expect(rows.map(x=>x.id)).not.toContain('p2');
    expect(rows.map(x=>x.id)).not.toContain('p15');
  });
  it('only returns available products in the same related category',()=>{
    const rows=recommendations(PRODUCTS,{mode:'related',anchor:[p('p5')],limit:4});
    expect(rows.map(x=>x.id)).toEqual(['p17']);
    expect(availableQuantity({...p('p1'),inventory:{quantity:2}},[{id:'p1',qty:2,stock:2,checked:true}])).toBe(0);
  });
  it('restores recent views in recency order, skips unknown and current IDs',()=>{
    expect(resolveRecent(PRODUCTS,['p5','missing','p1','p5','p2'],'p1').map(x=>x.id)).toEqual(['p5','p2']);
  });
});

it('counts exact packs in base units and excludes all selected product ids from Home suggestions',()=>{
  const unit=(id:string,multiplier:number,isDefault=false)=>({id,productId:'milk',name:id,multiplier,price:6500*multiplier,oldPrice:null,imagePath:null,isDefault,sortOrder:0});
  const milk={...p('p1'),id:'milk',inventory:{quantity:4},units:[unit('single',1,true),unit('box',4)]};
  const box={id:'milk:box',productId:'milk',unitId:'box',unitMultiplier:4,qty:1,stock:1,checked:true};
  expect(availableQuantity(milk,[box])).toBe(0);
  expect(availableQuantity({...milk,inventory:{quantity:7}},[box])).toBe(3);
  expect(availableQuantity(milk,[{...box,productId:undefined,unitId:undefined,unitMultiplier:undefined}])).toBe(0);
  expect(recommendations([milk],{mode:'personal',cart:[box]})).toEqual([]);
  const combo={...milk,id:'combo:milk',category:'combo',units:undefined};
  const comboLine={id:'combo:milk',qty:1,stock:1,checked:true};
  expect(recommendations([milk,combo],{mode:'personal',cart:[comboLine]}).map(x=>x.id)).toEqual(['milk']);
});
