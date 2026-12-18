import type { AdminProduct } from "../domain";

export interface ProductSaveOptions {
  /** A blank CSV stock cell on an existing SKU is not an inventory write. */
  preserveStock?: boolean;
}

export function productSavePayload(
  product: AdminProduct,
  mode: "create" | "update",
  { preserveStock = false }: ProductSaveOptions = {},
) {
  const { imagePreviewUrl: _preview, imagePath: _imagePath, stock, ...details } = product;
  if (mode === "create") return { ...details, initialStock: stock };
  return preserveStock ? details : { ...details, stock };
}

export function importStockCell(raw: string, existing?: Pick<AdminProduct, "stock">) {
  const value = raw.trim();
  return {
    stock: value === "" ? (existing?.stock ?? 0) : Number(value),
    preserveStock: !!existing && value === "",
  };
}
