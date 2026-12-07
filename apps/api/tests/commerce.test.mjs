import assert from "node:assert/strict";
import { quote, transition, groupOwnerCartCleanupIds, groupIsOpen, groupCanEditOwnItems, groupCanCheckout } from "../src/commerce-domain.ts";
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
assert.throws(() => quote(100000, { ...p, active: false }));
assert.throws(() => quote(100000, { ...p, minimum: 200000 }));
assert.equal(transition("pending", "cancelled"), true);
assert.equal(transition("cancelled", "cancelled"), false);
assert.equal(transition("shipping", "cancelled"), false);
console.log("8 assertions passed");

const originalCart = [
  { productId: "unchanged", quantity: 2 },
  { productId: "changed", quantity: 3 },
  { productId: "removed", quantity: 1 },
];
assert.deepEqual(
  groupOwnerCartCleanupIds(
    [
      { productId: "unchanged", quantity: 2 },
      { productId: "changed", quantity: 2 },
      { productId: "removed", quantity: 1 },
      { productId: "unchanged", quantity: 2 },
      { productId: "invalid", quantity: 0 },
      null,
    ],
    originalCart,
  ),
  ["unchanged"],
);
assert.deepEqual(groupOwnerCartCleanupIds(null, originalCart), []);
assert.deepEqual(groupOwnerCartCleanupIds([{ productId: "unchanged", quantity: 2 }], []), []);
console.log("11 assertions passed");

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
console.log("20 assertions passed");
