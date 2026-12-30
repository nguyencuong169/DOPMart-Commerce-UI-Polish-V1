import {describe,it,expect} from 'vitest';
import {validCatalogSnapshot, validPartnerSnapshot, validCategorySnapshot, validServerCartSnapshot, validComboSnapshot} from '../src/utils/catalogSnapshot';
const product={id:'qa',name:'Snack QA',category:'snacks',price:12000,inventory:{quantity:10,availableQuantity:8}};
const unit={id:'unit',productId:'qa',name:'Gói',multiplier:1,price:12000};
describe('HOME-01 public snapshot boundary',()=>{
  it('accepts empty, ordinary, legacy optional fields, and explicit units',()=>{
    expect(validCatalogSnapshot([])).toBe(true);
    expect(validCatalogSnapshot([product])).toBe(true);
    expect(validCatalogSnapshot([{...product,units:[unit],inventory:null}])).toBe(true);
  });
  it.each([null,{...product,units:[null]},{...product,units:[{...unit,multiplier:0}]},{...product,units:[{...unit,productId:'other'}]},{...product,variants:[null]},{...product,comboItems:[null]},{...product,inventory:{quantity:'10'}}])('rejects invalid nested catalog rows: %j', row=>{
    expect(validCatalogSnapshot([row])).toBe(false);
  });
  it('rejects invalid store preview rows before replacing the previous snapshot',()=>{
    const store={id:'seller',name:'Gian hàng',isOpenNow:true,previewProducts:[product]};
    expect(validPartnerSnapshot([store])).toBe(true);
    expect(validPartnerSnapshot([{...store,previewProducts:[null]}])).toBe(false);
    expect(validPartnerSnapshot([{...store,previewProducts:[{...product,units:[null]}]}])).toBe(false);
    expect(validPartnerSnapshot([{...store,previewProducts:[]}])).toBe(true);
  });
});

describe('HOME-01 category snapshot',()=>{
  it('accepts legitimate empty, optional metadata and valid category rows',()=>{
    expect(validCategorySnapshot([])).toBe(true);
    expect(validCategorySnapshot([{id:'snacks',name:'Snack',icon:null,sortOrder:0}])).toBe(true);
    expect(validCategorySnapshot([{id:'snacks',name:'Snack'}])).toBe(true);
  });
  it.each([null,{id:123,name:'Snack'},{id:'snacks',name:' '},{id:'snacks',name:'Snack',icon:{}},{id:'snacks',name:'Snack',sortOrder:'1'}])('rejects malformed category %j',row=>{
    expect(validCategorySnapshot([row])).toBe(false);
  });
  it('rejects duplicate category identifiers',()=>{
    expect(validCategorySnapshot([{id:'snacks',name:'Snack'},{id:'snacks',name:'Duplicate'}])).toBe(false);
  });
});

describe('HOME-01 authenticated cart snapshot boundary',()=>{
  const row={productId:'qa',quantity:1,unitId:'',unitMultiplier:1,unitPrice:12000,availableUnitStock:8,product:{...product,active:true}};
  it('accepts empty cart, valid aliases, combo rows and older responses without product snapshots',()=>{
    expect(validServerCartSnapshot([])).toBe(true);
    expect(validServerCartSnapshot([row,{...row,unitId:'unit'}])).toBe(true);
    expect(validServerCartSnapshot([{...row,product:undefined}])).toBe(true);
    expect(validServerCartSnapshot([{productId:'combo:qa',quantity:1,product:{...product,id:'combo:qa',category:'combo',active:true}}])).toBe(true);
  });
  it.each([null,{...row,quantity:'1'},{...row,quantity:0},{...row,quantity:Infinity},{...row,unitId:123},{...row,unitMultiplier:0},{...row,unitPrice:-1},{...row,availableUnitStock:-1},{...row,product:{...product,id:'other'}},{...row,product:{...product,units:[null]}}])('rejects malformed cart line: %j',row=>{
    expect(validServerCartSnapshot([row])).toBe(false);
  });
  it('rejects duplicate exact keys without conflating valid distinct units',()=>{
    expect(validServerCartSnapshot([row,row])).toBe(false);
    expect(validServerCartSnapshot([row,{...row,unitId:'unit'}])).toBe(true);
  });
});

describe('H16 public combo definition boundary',()=>{
  const definition={id:'combo-id',name:'QA',comboPrice:21000,isActive:true,status:'active',
    items:[{productId:'a',qty:1},{productId:'b',qty:2}],
    itemsResolved:[{productId:'a',imagePath:null,qty:1},{productId:'b',imagePath:'uploads/products/b.webp',qty:2}]};
  it('accepts a current valid definition, an empty list and optional legacy artwork',()=>{
    expect(validComboSnapshot([definition])).toBe(true);
    expect(validComboSnapshot([])).toBe(true);
    expect(validComboSnapshot([{...definition,itemsResolved:undefined}])).toBe(true);
  });
  it.each([
    [definition,{...definition,id:'combo:combo-id'}],
    [{...definition,comboPrice:'21000'}],[{...definition,isActive:'false'}],
    [{...definition,comboPrice:0}],[{...definition,status:'unknown'}],
    [{...definition,items:[{productId:'a',qty:1},{productId:'a',qty:1}]}],
    [{...definition,itemsResolved:[{productId:'a',imagePath:{}},{productId:'b',imagePath:null}]}],
    [{...definition,itemsResolved:[{productId:'a'},{productId:'c'}]}],
    [{...definition,itemsResolved:[{productId:'a',qty:3},{productId:'b'}]}],
    [{...definition,itemsResolved:[{productId:'a'}]}],
  ].map(rows=>({rows})))('rejects ambiguous or malformed definition $rows', ({rows})=>{
    expect(validComboSnapshot(rows)).toBe(false);
  });
});
