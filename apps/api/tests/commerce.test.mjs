import assert from "node:assert/strict";
import { quote, transition } from "../src/commerce-domain.ts";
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
