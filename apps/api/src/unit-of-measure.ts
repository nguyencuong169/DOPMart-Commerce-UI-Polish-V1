/**
 * Unit-of-measure arithmetic.
 *
 * Inventory is always stored in the product's base unit. Conversion rates are
 * the number of base units contained in one selected selling/purchasing unit.
 * Integer-only rates are intentional because Inventory.quantity is an Int.
 */
export type UnitDefinition = {
  id: string;
  name: string;
  conversionRate: number;
  isActive: boolean;
};

export function validateUnitDefinition(unit: UnitDefinition): void {
  if (
    !unit ||
    typeof unit.id !== "string" ||
    !unit.id.trim() ||
    typeof unit.name !== "string" ||
    !unit.name.trim() ||
    !Number.isSafeInteger(unit.conversionRate) ||
    unit.conversionRate <= 0
  ) {
    throw new Error("Invalid unit definition");
  }
}

export function toBaseQuantity(quantity: number, conversionRate: number): number {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new Error("Quantity must be a positive integer");
  }
  if (!Number.isSafeInteger(conversionRate) || conversionRate <= 0) {
    throw new Error("Conversion rate must be a positive integer");
  }
  const result = quantity * conversionRate;
  if (!Number.isSafeInteger(result)) {
    throw new Error("Converted quantity is out of range");
  }
  return result;
}

export function toBaseUnitCost(unitCost: number, conversionRate: number): number {
  if (!Number.isSafeInteger(unitCost) || unitCost < 0) {
    throw new Error("Unit cost must be a non-negative integer");
  }
  if (!Number.isSafeInteger(conversionRate) || conversionRate <= 0) {
    throw new Error("Conversion rate must be a positive integer");
  }
  return Math.floor((unitCost + Math.floor(conversionRate / 2)) / conversionRate);
}

export function fromBaseQuantity(baseQuantity: number, conversionRate: number): number {
  if (!Number.isSafeInteger(baseQuantity) || baseQuantity < 0) {
    throw new Error("Base quantity must be a non-negative integer");
  }
  if (!Number.isSafeInteger(conversionRate) || conversionRate <= 0) {
    throw new Error("Conversion rate must be a positive integer");
  }
  if (baseQuantity % conversionRate !== 0) {
    throw new Error("Base quantity cannot be represented in the selected unit");
  }
  return baseQuantity / conversionRate;
}

/** Weighted-average base-unit cost using the actual receipt-line total cost.
 * Rounds once at the final base-unit result, avoiding per-line floor loss.
 */
export function weightedAverageBaseCost(
  oldBaseQuantity: number,
  oldBaseUnitCost: number,
  addedSelectedQuantity: number,
  selectedUnitCost: number,
  conversionRate: number,
): number {
  for (const value of [oldBaseQuantity, oldBaseUnitCost, addedSelectedQuantity, selectedUnitCost, conversionRate]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid weighted-average input");
  }
  if (conversionRate <= 0 || addedSelectedQuantity <= 0) throw new Error("Invalid weighted-average input");
  const addedBaseQuantity = BigInt(addedSelectedQuantity) * BigInt(conversionRate);
  const totalBaseQuantity = BigInt(oldBaseQuantity) + addedBaseQuantity;
  if (totalBaseQuantity <= 0n) throw new Error("Total quantity must be positive");
  const totalCost = BigInt(oldBaseQuantity) * BigInt(oldBaseUnitCost)
    + BigInt(addedSelectedQuantity) * BigInt(selectedUnitCost);
  const rounded = (totalCost + totalBaseQuantity / 2n) / totalBaseQuantity;
  const result = Number(rounded);
  if (!Number.isSafeInteger(result)) throw new Error("Weighted-average cost is out of range");
  return result;
}
