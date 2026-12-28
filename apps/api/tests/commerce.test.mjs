import assert from "node:assert/strict";
import { dopVoucherEligibleSubtotal, bestVoucherRecommendation, checkoutReviewToken, NoBenefitVoucherError, VoucherMinimumError, quote, transition, retailPriceFromCost, sanitizePublicProduct, sanitizeCustomerOrder, groupIsOpen, groupCanEditOwnItems, groupCanCheckout, groupCanCancel, groupCanLeave, groupAfterLeave } from "../src/commerce-domain.ts";
const p = {
  kind: "shipping",
  value: 20000,
  minimum: 0,
  active: true,
  startsAt: null,
  endsAt: null,
};
assert.equal(quote(100000, null).total, 100000);
assert.throws(() => quote(100000, p), NoBenefitVoucherError);
assert.equal(quote(100000, { ...p, kind: "percent", value: 10 }).total, 90000);
assert.deepEqual(quote(100000, null), { subtotal: 100000, shippingFee: 0, discount: 0, merchandiseDiscount: 0, shippingDiscount: 0, total: 100000 });
assert.deepEqual(quote(100000, { ...p, kind: "fixed", value: 20000 }), { subtotal: 100000, shippingFee: 0, discount: 20000, merchandiseDiscount: 20000, shippingDiscount: 0, total: 80000 });
assert.deepEqual(quote(100000, { ...p, kind: "percent", value: 10 }), { subtotal: 100000, shippingFee: 0, discount: 10000, merchandiseDiscount: 10000, shippingDiscount: 0, total: 90000 });
assert.equal(retailPriceFromCost(0), 0);
assert.equal(retailPriceFromCost(38000), 43700);
assert.equal(retailPriceFromCost(7350), 8500);
assert.equal(retailPriceFromCost(7425), 8500);
assert.equal(retailPriceFromCost(6733), 7700);
assert.equal(retailPriceFromCost(8925), 10300);
assert.deepEqual(sanitizePublicProduct({ id: "sku-1", price: 10000, costPrice: 8700, costKnown: true }), { id: "sku-1", price: 10000, isNew: false, isFeatured: false });
assert.equal(sanitizePublicProduct({ id: "sku-2", createdAt: new Date(Date.now() - 2 * 864e5) }).isNew, true);
assert.equal(sanitizePublicProduct({ id: "sku-3", createdAt: new Date(Date.now() - 30 * 864e5), isNew: true, isFeatured: true }).isNew, false);
assert.equal(sanitizePublicProduct({ id: "sku-3", isFeatured: true }).isFeatured, false);
assert.deepEqual(sanitizeCustomerOrder({ id: "ord-1", sourceChannel: "dop_app", items: [{ productId: "sku-1", quantity: 2, unitPrice: 10000, unitCostAtSale: 8700 }] }), { id: "ord-1", items: [{ productId: "sku-1", quantity: 2, unitPrice: 10000 }] });
assert.deepEqual(sanitizeCustomerOrder({ id: "ord-2", sourceChannel: null }), { id: "ord-2" });
assert.throws(() => quote(100000, { ...p, active: false }));
assert.throws(() => quote(100000, { ...p, minimum: 200000 }), NoBenefitVoucherError);
const minimumOffer = { ...p, kind: "percent", value: 15, minimum: 200000 };
assert.throws(() => quote(141400, minimumOffer), error => error instanceof VoucherMinimumError &&
  error.minimum===200000 && error.subtotal===141400 && error.shortfall===58600);
assert.equal(quote(200000, minimumOffer).total, 170000);
assert.throws(() => quote(141400, { ...minimumOffer, endsAt:new Date("2020-01-01") }),
  error => !(error instanceof VoucherMinimumError));
assert.equal(transition("pending", "cancelled"), true);
assert.equal(transition("cancelled", "cancelled"), false);
assert.equal(transition("shipping", "cancelled"), false);

const now = new Date("2026-12-07T08:00:00.000Z");
const expiresLater = new Date("2026-12-07T08:30:00.000Z");
const alreadyExpired = new Date("2026-12-07T07:59:00.000Z");
assert.equal(groupIsOpen("OPEN", expiresLater, now), true);
assert.equal(groupIsOpen("OPEN", alreadyExpired, now), false);
assert.equal(groupIsOpen("LOCKED", expiresLater, now), false);
assert.equal(groupCanEditOwnItems("OPEN", expiresLater, true, now), true);
assert.equal(groupCanEditOwnItems("OPEN", expiresLater, false, now), false);
assert.equal(groupCanEditOwnItems("LOCKED", expiresLater, true, now), false);
assert.equal(groupCanCheckout("LOCKED", true), true);
assert.equal(groupCanCheckout("LOCKED", false), false);
assert.equal(groupCanCheckout("OPEN", true), false);
console.log("group order domain assertions passed");

assert.throws(() => quote(1,{...p,kind:"percent",value:15}), NoBenefitVoucherError);
assert.throws(() => quote(0,{...p,kind:"fixed",value:1000}), NoBenefitVoucherError);
assert.equal(quote(2000,{...p,kind:"fixed",value:10000}).total,0);
const a={productId:"a",unitId:"each",quantity:2,unitPrice:1000};
const b={productId:"b",unitId:"each",quantity:1,unitPrice:2000};
const q=quote(4000,null);
const token=(lines,scope="test",code=null)=>checkoutReviewToken(scope,{lines,snapshots:[]},code,q);
assert.equal(token([a,b]),token([b,a]));
assert.notEqual(token([a,b]),token([{...a,quantity:1,unitPrice:2000},b])); // same total, different basket
assert.notEqual(token([a,b]),token([{...a,unitId:"pack"},b]));
assert.notEqual(token([a,b]),token([a,b],"different-cart"));
assert.notEqual(token([a,b]),token([a,b],"test","different-voucher"));

// Group cancel / leave rules.
assert.equal(groupCanCancel("OPEN", true), true);
assert.equal(groupCanCancel("LOCKED", true), true);
assert.equal(groupCanCancel("LOCKED", true, true), false); // checkout running
assert.equal(groupCanCancel("OPEN", false), false); // members cannot cancel
for (const status of ["ORDERED", "EXPIRED", "CANCELLED"]) assert.equal(groupCanCancel(status, true), false);
const later = new Date(Date.now() + 60000), earlier = new Date(Date.now() - 1000);
assert.equal(groupCanLeave("OPEN", later, false), true);
assert.equal(groupCanLeave("OPEN", later, true), false); // owner cancels instead
assert.equal(groupCanLeave("OPEN", earlier, false), false);
assert.equal(groupCanLeave("LOCKED", later, false), false);
assert.equal(groupAfterLeave([{ ready: true }], 2), "lock"); // idle member no longer blocks
assert.equal(groupAfterLeave([{ ready: true }, { ready: false }], 2), "open");
assert.equal(groupAfterLeave([{ ready: true }], 0), "reset");
assert.equal(groupAfterLeave([{ ready: false }], 0), "open");

const recBase={...p,kind:"percent",minimum:0,quantityLimit:0,used:0};
const recNow=new Date("2026-12-01T12:00:00Z");
assert.deepEqual(bestVoucherRecommendation(141400,[
 {...recBase,code:"DOP10",value:10},
 {...recBase,code:"A-FIXED",kind:"fixed",value:16968},
 {...recBase,code:"OFFICE12",value:12},
 {...recBase,code:"OUT-OF-QUOTA",value:99,quantityLimit:2,used:2},
 {...recBase,code:"TOO-HIGH",value:90,minimum:150000},
 {...recBase,code:"FUTURE",value:80,startsAt:new Date("2027-01-01")},
 {...recBase,code:"EXPIRED",value:80,endsAt:recNow},
 {...recBase,code:"FREE-SHIP",kind:"shipping",value:20000},
],recNow),{code:"A-FIXED",discount:16968,total:124432});
assert.equal(bestVoucherRecommendation(50,[{...recBase,code:"NO",minimum:100,value:50}],recNow),null);
assert.deepEqual(bestVoucherRecommendation(141400,[
 {...recBase,code:"BIG-PERCENT",value:13},
 {...recBase,code:"MORE-CASH",kind:"fixed",value:20000},
],recNow),{code:"MORE-CASH",discount:20000,total:121400});

// Same SKU can be full-price in one unit, discounted in another, and part of a combo.
assert.equal(dopVoucherEligibleSubtotal([
 {productId:'a',unitId:'single',quantity:2,unitPrice:10000},
 {productId:'a',unitId:'pack',quantity:1,unitPrice:35000},
 {productId:'a',unitId:'single',sourceComboId:'combo-x',quantity:1,unitPrice:8000},
 {productId:'b',quantity:1,unitPrice:20000},
 {productId:'c',quantity:1,unitPrice:10000},
],new Map([
 ['a',{partnerStoreId:null,oldPrice:12000,units:[{id:'single',oldPrice:null},{id:'pack',oldPrice:40000}]}],
 ['b',{partnerStoreId:'partner',oldPrice:null,units:[]}],
 ['c',{partnerStoreId:null,oldPrice:12000,units:[]}],
])),20000);
