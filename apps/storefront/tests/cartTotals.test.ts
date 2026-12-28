import {describe,it,expect} from 'vitest';
import {calculateCartTotals,catalogBasketSummary} from '../src/utils/cartTotals';
import {PRODUCTS} from './fixtures/catalog';
const p={...PRODUCTS[0],inventory:{quantity:45,availableQuantity:45}};
const LIST=[p,...PRODUCTS.slice(1)];
const item={id:p.id,qty:2,checked:true,stock:45};
describe('cart totals',()=>{
 it('caps quantity at stock',()=>expect(calculateCartTotals([{...item,qty:100}],LIST,null).enriched[0].qty).toBe(45));
 it('requires no shipping fee for internal office delivery and FREESHIP never discounts merchandise',()=>{
   expect(calculateCartTotals([item],LIST,{code:'FREESHIP',amount:20000}).grandTotal).toBe(p.price*2);
   const qualifying=calculateCartTotals([{...item,qty:14}],LIST,{code:'FREESHIP',amount:20000});
   expect(qualifying.shippingFee).toBe(0);
   expect(qualifying.shippingDiscount).toBe(0);
   expect(qualifying.couponDiscount).toBe(0);
   expect(qualifying.grandTotal).toBe(p.price*14);
 });
 it('excludes zero stock',()=>expect(calculateCartTotals([{...item,stock:0}],LIST,null).grandTotal).toBe(0));
 it('ignores missing product IDs',()=>expect(calculateCartTotals([{...item,id:'missing'}],LIST,null).grandTotal).toBe(0));
 it('excludes unchecked items',()=>expect(calculateCartTotals([{...item,checked:false}],LIST,null).grandTotal).toBe(0));
 it('calculates subtotal',()=>expect(calculateCartTotals([item],LIST,null).subtotal).toBe(p.price*2));
 it('caps coupon',()=>expect(calculateCartTotals([item],LIST,{amount:1e9}).grandTotal).toBe(0));
 it('uses updated inventory and price instead of stale cart product',()=>{
   const current={...p,price:21000,inventory:{quantity:1}};
   const total=calculateCartTotals([{...item,product:p}],[current],null);
   expect(total.enriched[0].qty).toBe(1);expect(total.subtotal).toBe(21000);
 });
 it('excludes a newly sold-out product',()=>expect(calculateCartTotals([{...item,product:p}],[{...p,inventory:{quantity:0}}],null).enriched).toEqual([]));
});

it('shows all basket lines including unchecked items, without shipping and discounts',()=>{
  expect(catalogBasketSummary([{...item,checked:false}],LIST)).toEqual({subtotal:p.price*2,reviewRequired:false});
});
it('flags the basket for review if stock or product data changed',()=>{
  expect(catalogBasketSummary([{...item,product:p}],[{...p,inventory:{quantity:1}}])).toEqual({subtotal:p.price,reviewRequired:true});
  expect(catalogBasketSummary([{...item,id:'missing'}],LIST).reviewRequired).toBe(true);
});

describe('shared inventory across sale units', () => {
  const pack = { ...item, id: 'pack', productId: p.id, unitMultiplier: 6, qty: 7 };
  const singles = { ...item, qty: 4 };
  it('flags 42 + 4 against 45 available, without changing the selected lines', () => {
    const result = calculateCartTotals([pack, singles], LIST, null);
    expect(result.sharedStockConflict).toBe(p.name);
    expect(result.selectedItems.map(row => row.qty)).toEqual([7, 4]);
  });
  it('allows exactly the stock limit and ignores unselected packs', () => {
    expect(calculateCartTotals([pack, {...singles, qty: 3}], LIST, null).sharedStockConflict).toBeUndefined();
    expect(calculateCartTotals([{...pack, checked: false}, singles], LIST, null).sharedStockConflict).toBeUndefined();
  });
});

describe('V1 guest basket uses current sale-unit data', () => {
  const unit = {id:'pack',productId:p.id,name:'Lốc 6 lon',multiplier:6,price:72000,oldPrice:75000,imagePath:null,isDefault:false,sortOrder:1};
  const pack = {...item,id:p.id+':pack',productId:p.id,unitId:'pack',unitMultiplier:6,unitName:'Lốc 6 lon',unitPrice:70000,qty:1};
  it('updates the guest unit price from the catalog, not the saved price', () => {
    const result=calculateCartTotals([pack],[{...p,units:[unit]}],null,true);
    expect(result.subtotal).toBe(72000);
    expect(result.enriched[0].unitPrice).toBe(72000);
    expect(calculateCartTotals([pack],[{...p,units:[unit]}],null).subtotal).toBe(70000);
  });
  it('uses the latest guest unit name and multiplier for inventory review', () => {
    const product={...p,units:[{...unit,name:'Lốc 10 lon',multiplier:10}],inventory:{quantity:9}};
    expect(calculateCartTotals([pack],[product],null,true).enriched).toEqual([]);
    const row=calculateCartTotals([pack],[{...product,inventory:{quantity:20}}],null,true).enriched[0];
    expect(row).toMatchObject({unitName:'Lốc 10 lon',unitMultiplier:10,stock:2});
  });
  it('renders the selected pack photo or an honest empty state, never the base can', () => {
    const product={...p,imagePath:'uploads/products/test/can.webp',units:[unit]};
    const withoutPhoto=calculateCartTotals([pack],[product],null,true).enriched[0];
    expect(withoutPhoto.product.imagePath).toBeNull();
    expect(withoutPhoto.unitPrice).toBe(72000);
    const withPhoto=calculateCartTotals([pack],[{...product,units:[{...unit,imagePath:'uploads/products/test/pack.webp'}]}],null,true).enriched[0];
    expect(withPhoto.product.imagePath).toBe('uploads/products/test/pack.webp');
  });
  it('does not silently convert a deleted guest sale unit to another unit', () => {
    const result=calculateCartTotals([pack],[{...p,units:[]}],null,true);
    expect(result.enriched).toEqual([]);
    expect(result.subtotal).toBe(0);
  });
});
