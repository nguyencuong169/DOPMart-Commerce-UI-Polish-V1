import type { AdminProduct } from "../domain";

export interface ProductSaveOptions {
  /** Legacy bulk-import call-site option; every metadata update now preserves stock. */
  preserveStock?: boolean;
  saleUnitWrite?: "base-only" | "preserve";
  deferReload?: boolean;
  keepTarget?: boolean;
}

export function productSavePayload(
  product: AdminProduct,
  mode: "create" | "update",
  options: ProductSaveOptions = {},
) {
  const { imagePreviewUrl: _preview, imagePath: _imagePath, partnerStore: _partnerStore, stock, ...details } = product;
  if (mode === "create") return { ...details, initialStock: stock };
  const { units, ...metadata } = details;
  if (options.saleUnitWrite) return {
    ...metadata,
    ...(options.keepTarget ? { target: undefined } : {}),
    saleUnitWrite: options.saleUnitWrite,
  };
  // Unit artwork is managed separately; a catalog draft must not replay old image paths.
  return { ...metadata, ...(units ? { units: units.map(({ imagePath: _unitImage, ...unit }) => unit) } : {}) };
}

export function importStockCell(raw: string, existing?: Pick<AdminProduct, "stock">) {
  const value = raw.trim();
  return {
    stock: value === "" ? (existing?.stock ?? 0) : Number(value),
    preserveStock: !!existing && value === "",
  };
}
