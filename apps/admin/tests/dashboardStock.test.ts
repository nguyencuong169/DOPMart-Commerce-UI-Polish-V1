import { describe, expect, it } from "vitest";
import type { AdminProduct } from "../src/domain";
import { dashboardStockAlerts } from "../src/utils/dashboardStock";

function product(id: string, patch: Partial<AdminProduct> = {}): AdminProduct {
  return { id, sku: id, name: id, category: "drinks", active: true, selling: true,
    price: 100, target: 6, stock: 10, unit: "Lốc 6", ...patch };
}

describe("Dashboard stock signals", () => {
  it("does not turn reservations into a physical replenishment recommendation", () => {
    const alerts = dashboardStockAlerts([
      product("inactive", { active: false, stock: 0 }),
      product("normal"),
      product("low", { stock: 3, reservedQuantity: 2 }),
      product("held", { reservedQuantity: 10, units: [{ name: "Lon", multiplier: 1, price: 100 }] }),
      product("none", { stock: 0 }),
    ]);
    expect(alerts.map(x => [x.product.id, x.available, x.shortage, x.unit])).toEqual([
      ["none", 0, 6, "Lốc 6"],
      ["held", 0, 0, "Lon"],
      ["low", 1, 3, "Lốc 6"],
    ]);
  });
  it("preserves explicit zero availability and uses the stock base unit", () => {
    const [alert] = dashboardStockAlerts([
      product("held", { stock: 10, availableStock: 0, baseUnit: "Hộp" }),
    ]);
    expect(alert).toMatchObject({ available: 0, shortage: 0, unit: "Hộp" });
  });
});
