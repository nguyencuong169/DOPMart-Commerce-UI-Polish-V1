import test from "node:test";
import assert from "node:assert/strict";
import {
  validateUnitDefinition,
  toBaseQuantity,
  toBaseUnitCost,
  fromBaseQuantity,
  weightedAverageBaseCost,
} from "../src/unit-of-measure.ts";

test("converts a selling-unit quantity into base inventory units", () => {
  assert.equal(toBaseQuantity(3, 6), 18);
});

test("converts receipt cost into cost per base unit", () => {
  assert.equal(toBaseUnitCost(72000, 6), 12000);
});

test("converts an exactly representable base quantity back to selected units", () => {
  assert.equal(fromBaseQuantity(18, 6), 3);
});

test("rejects fractional or unsafe conversion rates", () => {
  assert.throws(() => toBaseQuantity(2, 1.5), /positive integer/);
  assert.throws(() => toBaseQuantity(2, 0), /positive integer/);
});

test("rejects quantities that cannot be represented in selected units", () => {
  assert.throws(() => fromBaseQuantity(7, 6), /cannot be represented/);
});

test("rejects invalid and overflowing quantities", () => {
  assert.throws(() => toBaseQuantity(0, 6), /positive integer/);
  assert.throws(() => toBaseQuantity(Number.MAX_SAFE_INTEGER, 2), /out of range/);
});

test("validates a product unit definition", () => {
  assert.doesNotThrow(() => validateUnitDefinition({
    id: "pack", name: "Lốc 6 hộp", conversionRate: 6, isActive: true,
  }));
  assert.throws(() => validateUnitDefinition({
    id: "bad", name: "Invalid", conversionRate: 0, isActive: true,
  }), /Invalid unit definition/);
});

test("rounds receipt unit cost to base-unit cost instead of truncating it", () => {
  assert.equal(toBaseUnitCost(10001, 6), 1667);
});

test("calculates weighted-average cost from full receipt-line cost", () => {
  assert.equal(weightedAverageBaseCost(10, 1000, 2, 7200, 6), 1109);
});

test("rejects invalid weighted-average inputs", () => {
  assert.throws(() => weightedAverageBaseCost(10, 1000, 2, 7200, 0), /Invalid weighted-average input/);
});
