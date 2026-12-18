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

  it("preserves intentional zero and numeric updates, and ordinary product edits", () => {
    for (const value of ["0", "12"]) {
      const { stock, preserveStock } = importStockCell(value, product);
      expect(productSavePayload({ ...product, stock }, "update", { preserveStock }))
        .toHaveProperty("stock", Number(value));
    }
    expect(productSavePayload(product, "update")).toHaveProperty("stock", 88);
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
