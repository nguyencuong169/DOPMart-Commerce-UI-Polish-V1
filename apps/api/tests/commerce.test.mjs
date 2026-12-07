import assert from "node:assert/strict";
import { quote, transition, groupOwnerCartCleanupPlan, groupIsOpen, groupCanEditOwnItems, groupCanCheckout } from "../src/commerce-domain.ts";
const p = {
  kind: "shipping",
  value: 20000,
  minimum: 0,
  active: true,
  startsAt: null,
  endsAt: null,
};
assert.equal(quote(100000, null).total, 115000);
assert.equal(quote(100000, p).total, 100000);
assert.equal(quote(100000, { ...p, kind: "percent", value: 10 }).total, 105000);
assert.deepEqual(quote(100000, null), { subtotal: 100000, shippingFee: 15000, discount: 0, merchandiseDiscount: 0, shippingDiscount: 0, total: 115000 });
assert.deepEqual(quote(100000, p), { subtotal: 100000, shippingFee: 15000, discount: 15000, merchandiseDiscount: 0, shippingDiscount: 15000, total: 100000 });
assert.deepEqual(quote(100000, { ...p, kind: "fixed", value: 20000 }), { subtotal: 100000, shippingFee: 15000, discount: 20000, merchandiseDiscount: 20000, shippingDiscount: 0, total: 95000 });
assert.deepEqual(quote(100000, { ...p, kind: "percent", value: 10 }), { subtotal: 100000, shippingFee: 15000, discount: 10000, merchandiseDiscount: 10000, shippingDiscount: 0, total: 105000 });
assert.throws(() => quote(100000, { ...p, active: false }));
assert.throws(() => quote(100000, { ...p, minimum: 200000 }));
assert.equal(transition("pending", "cancelled"), true);
assert.equal(transition("cancelled", "cancelled"), false);
assert.equal(transition("shipping", "cancelled"), false);

const originalCart = [
  { productId: "unchanged", quantity: 2 },
  { productId: "changed", quantity: 3 },
  { productId: "partial", quantity: 5 },
  { productId: "removed", quantity: 1 },
  { productId: "not-bought", quantity: 4 },
];
assert.deepEqual(
  groupOwnerCartCleanupPlan(
    [
      { productId: "unchanged", quantity: 2, copiedQuantity: 2 },
      { productId: "changed", quantity: 3, copiedQuantity: 3 },
      { productId: "partial", quantity: 5, copiedQuantity: 3 },
      { productId: "removed", quantity: 1, copiedQuantity: 1 },
      { productId: "not-bought", quantity: 4, copiedQuantity: 4 },
      { productId: "invalid", quantity: 0, copiedQuantity: 1 },
      null,
    ],
    originalCart,
    [
      { productId: "unchanged", quantity: 2 },
      { productId: "changed", quantity: 1 },
      { productId: "partial", quantity: 2 },
      { productId: "removed", quantity: 1 },
    ],
  ),
  [
    { productId: "unchanged", remainingQuantity: 0 },
    { productId: "changed", remainingQuantity: 2 },
    { productId: "partial", remainingQuantity: 3 },
    { productId: "removed", remainingQuantity: 0 },
  ],
);
assert.deepEqual(
  groupOwnerCartCleanupPlan(
    [{ productId: "partial", quantity: 5, copiedQuantity: 3 }],
    [{ productId: "partial", quantity: 7 }],
    [{ productId: "partial", quantity: 2 }],
  ),
  [],
  "personal cart edits after group creation must be preserved",
);
assert.deepEqual(
  groupOwnerCartCleanupPlan(
    [{ productId: "partial", quantity: 5, copiedQuantity: 3 }],
    originalCart,
    [],
  ),
  [],
  "a group line not purchased must not be removed from the personal cart",
);
assert.deepEqual(groupOwnerCartCleanupPlan(null, originalCart, []), []);
assert.deepEqual(
  groupOwnerCartCleanupPlan(
    [{ productId: "legacy", quantity: 2 }],
    [{ productId: "legacy", quantity: 2 }],
    [{ productId: "legacy", quantity: 2 }],
  ),
  [],
  "legacy snapshots without copied quantity are left untouched",
);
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
