import { describe, expect, it, vi } from 'vitest';
import type { CartItem, Product, ProductUnit } from '../src/types';
import { addMoodPair, confirmedMoodPicksMatch, selectMoodPairs, stillMatchesMoodPick } from '../src/utils/homeMood';

function unit(id: string, multiplier: number, price: number, isDefault = false): ProductUnit {
  return { id, productId: '', name: id, multiplier, price, oldPrice: null, imagePath: null, isDefault, sortOrder:0 };
}
function product(id: string, category: string, price: number, extra: Partial<Product> & {active?:boolean} = {}): Product {
  return { id, name:id, category, price, inventory:{quantity:10}, isNew:false, isFeatured:false, ...extra } as Product;
}
const drink = product('milk','drinks',40000,{ units:[unit('pack',4,40000,true),unit('single',1,10500)] });
const snack = product('snack','snacks',10200);
const sample = [drink,snack];
const line = (id:string, unitId:string, qty:number, unitMultiplier=1):CartItem => ({id:id+(unitId?':'+unitId:''),productId:id,unitId,qty,unitMultiplier,stock:10,checked:true});

describe('DOP Mood', () => {
  it('uses actual smallest selling unit and inclusive budget with distinct products', () => {
    const equal = product('snack','snacks',19500);
    const p=selectMoodPairs([drink,equal],[],'pair',30000)[0];
    expect(p.total).toBe(30000);
    expect(p.items[0]).toMatchObject({unitId:'single',price:10500,multiplier:1});
    expect(p.items.map(x=>x.product.id)).toEqual(['milk','snack']);
    expect(selectMoodPairs([drink,product('too-high','snacks',19501)],[],'pair',30000)).toEqual([]);
  });

  it('excludes partner, inactive, combo, out of stock, invalid unit and already-held stock',()=>{
    const invalid = product('invalid','snacks',1000,{units:[unit('x',0,1000)]});
    const source=[drink,snack,product('partner','snacks',1,{partnerStoreId:'store'}),product('hidden','snacks',1,{active:false}),
      product('empty','snacks',1,{inventory:{quantity:10,availableQuantity:0}}),product('combo','combo',1),invalid];
    expect(selectMoodPairs(source,[],'pair',30000).map(p=>p.items[1].product.id)).toEqual(['snack']);
    expect(selectMoodPairs(source,[line('milk','pack',2,4),line('milk','single',2)],'pair',30000)).toEqual([]);
  });

  it('changes intent honestly and never invents a missing category',()=>{
    const all=[...sample,product('meal','noodles',7000),product('candy','candy',25000)];
    expect(selectMoodPairs(all,[],'meal',30000)[0].items[0].product.id).toBe('meal');
    expect(selectMoodPairs(all,[],'sweet',30000)).toEqual([]);
    expect(selectMoodPairs(all,[],'sweet',50000)[0].items[0].product.id).toBe('candy');
  });

  it('revalidates exact same unit, price, category, seller and per-unit stock',()=>{
    const pick=selectMoodPairs(sample,[],'pair',30000)[0].items[0];
    expect(stillMatchesMoodPick(pick,sample,[])).toBe(true);
    expect(stillMatchesMoodPick(pick,[{...drink,units:[unit('single',1,11000)]},snack],[])).toBe(false);
    expect(stillMatchesMoodPick(pick,[{...drink,units:[unit('other',1,10500)]},snack],[])).toBe(false);
    expect(stillMatchesMoodPick(pick,[{...drink,partnerStoreId:'seller'},snack],[])).toBe(false);
    expect(stillMatchesMoodPick(pick,sample,[line('milk','single',10)])).toBe(false);
  });

  it('never retries the first item or writes the second after an uncertain first operation',async()=>{
    const pair=selectMoodPairs(sample,[],'pair',30000)[0];
    const add=vi.fn(async()=>false);
    expect(await addMoodPair(pair,{prepare:async()=>true,add})).toEqual({confirmed:0,review:true});
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('stops on partial failure, target/price change, or throws and reports confirmed count only',async()=>{
    const pair=selectMoodPairs(sample,[],'pair',30000)[0];
    const add=vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await addMoodPair(pair,{prepare:async()=>true,add})).toEqual({confirmed:1,review:true});
    expect(add).toHaveBeenCalledTimes(2);
    const stop=vi.fn(async()=>true);
    expect(await addMoodPair(pair,{prepare:async i=>i===0,add:stop})).toEqual({confirmed:1,review:true});
    expect(stop).toHaveBeenCalledTimes(1);
    expect(await addMoodPair(pair,{prepare:async()=>false,add:stop})).toEqual({confirmed:0,review:false});
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe('DOP Mood whole-pair acceptance',()=>{
  const pair=selectMoodPairs(sample,[],'pair',30000)[0];
  const confirmed=pair.items.map(pick=>({pick,quantity:1}));
  const first={...line('milk','single',1),unitPrice:10500};
  const second={...line('snack','',1),unitPrice:10200};
  it('accepts only the exact acknowledged prefix against one snapshot',()=>{
    expect(confirmedMoodPicksMatch(confirmed.slice(0,1),sample,[first],false)).toBe(true);
    expect(confirmedMoodPicksMatch(confirmed,sample,[first,second],false)).toBe(true);
    expect(confirmedMoodPicksMatch(confirmed,sample,[second],false)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,sample,[{...first,qty:2},second],false)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,sample,[{...first,unitPrice:45000},second],false)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,sample,[{...first,unitMultiplier:2},second],false)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,sample,[{...first,id:'milk:pack',unitId:'pack'},second],false)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,sample,[first,first,second],false)).toBe(false);
    // Unrelated basket edits are not an error.
    expect(confirmedMoodPicksMatch(confirmed,sample,[first,second,line('unrelated','',2)],false)).toBe(true);
  });
  it('checks current catalogue identity and guest terms, not old persisted price hints',()=>{
    expect(confirmedMoodPicksMatch(confirmed,sample,[{...first,unitPrice:1},second],true)).toBe(true);
    expect(confirmedMoodPicksMatch(confirmed,[{...drink,units:[unit('single',2,10500)]},snack],[first,second],true)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,[{...drink,units:[unit('single',1,45000)]},snack],[first,second],true)).toBe(false);
    expect(confirmedMoodPicksMatch(confirmed,[snack],[first,second],false)).toBe(false);
  });
});
