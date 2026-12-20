import { describe, expect, it } from "vitest";
import { importStockCell, productSavePayload } from "../src/utils/productSavePayload";
import type { AdminProduct } from "../src/domain";

const product: AdminProduct = {
  id: "sample", sku: "sample", name: "Sample", category: "drinks", price: 1000,
  stock: 88, target: 100, active: true, selling: true, imagePath: "/uploads/sample.webp",
};

describe("product CSV stock intent", () => {
  it("omits stock from an existing-SKU update when its cell is blank or whitespace", () => {
    const { stock, preserveStock } = importStockCell(" ", product);
    expect(stock).toBe(88);
    const payload = productSavePayload({ ...product, stock }, "update", { preserveStock });
    expect(JSON.parse(JSON.stringify(payload))).not.toHaveProperty("stock");
    expect(payload).not.toHaveProperty("initialStock");
    expect(payload).not.toHaveProperty("imagePath");
  });

  it("never sends a stock snapshot from a metadata edit, even with explicit zero or a legacy CSV value", () => {
    for (const stock of [0, 12, 88]) {
      const payload = productSavePayload({ ...product, stock }, "update", { preserveStock: false });
      expect(payload).not.toHaveProperty("stock");
      expect(payload).not.toHaveProperty("initialStock");
      expect(payload).toHaveProperty("name", product.name);
    }
    expect(productSavePayload(product, "update")).not.toHaveProperty("stock");
  });

  it("uses initialStock for creates, with blank defaulting to zero", () => {
    const { stock, preserveStock } = importStockCell("");
    expect(preserveStock).toBe(false);
    const payload = productSavePayload({ ...product, stock }, "create");
    expect(payload).toHaveProperty("initialStock", 0);
    expect(payload).not.toHaveProperty("stock");
    expect(productSavePayload({ ...product, stock: 4 }, "create")).toHaveProperty("initialStock", 4);
  });
});

it("sends only an explicit write mode, never the stale full unit list on CSV or metadata-only form saves", () => {
  const stocked = { ...product, units: [{ name: "Lốc 6", multiplier: 6, price: 45000, imagePath: "uploads/products/pack.webp" }] };
  const csv = productSavePayload(stocked, "update", { saleUnitWrite: "base-only", keepTarget: true });
  expect(JSON.parse(JSON.stringify(csv))).not.toHaveProperty("target");
  expect(csv).not.toHaveProperty("units");
  const metadata = productSavePayload(stocked, "update", { saleUnitWrite: "preserve" });
  expect(metadata).toHaveProperty("saleUnitWrite", "preserve");
  expect(metadata).not.toHaveProperty("units");
  expect(productSavePayload(stocked, "update")).toHaveProperty("units.0.name", "Lốc 6");
  expect(productSavePayload(stocked, "update")).not.toHaveProperty("units.0.imagePath");
});

it("preserves partnerStoreId while stripping the nested partnerStore relation object", () => {
  const linked: AdminProduct = {
    ...product,
    partnerStoreId: "bep-nha-may",
    partnerStore: { id: "bep-nha-may", name: "Bếp Nhà Mây", status: "ACTIVE" },
  };
  const createPayload = productSavePayload(linked, "create");
  expect(createPayload).toHaveProperty("partnerStoreId", "bep-nha-may");
  expect(createPayload).not.toHaveProperty("partnerStore");

  const updatePayload = productSavePayload(linked, "update");
  expect(updatePayload).toHaveProperty("partnerStoreId", "bep-nha-may");
  expect(updatePayload).not.toHaveProperty("partnerStore");
});
