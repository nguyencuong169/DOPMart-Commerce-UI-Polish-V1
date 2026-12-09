function resolveApiOrigin(): string {
  const apiBase = (import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api")
    .replace(/\/+$/, "");
  return apiBase.replace(/\/api$/i, "");
}

/** Resolve a persisted API-relative product image path to its public API-host URL. */
export function resolveAdminProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === "string" ? imagePath.trim() : "";
  if (
    !path.startsWith("uploads/products/") ||
    path.includes("\\") ||
    path.split("/").includes("..")
  ) return "";

  return resolveApiOrigin() + "/" + path;
}

/** Resolve a persisted API-relative category image path to its public API-host URL. */
export function resolveAdminCategoryImageUrl(iconPath?: string | null): string {
  const path = typeof iconPath === "string" ? iconPath.trim() : "";
  if (
    !path.startsWith("uploads/categories/") ||
    path.includes("\\") ||
    path.split("/").includes("..")
  ) return "";

  return resolveApiOrigin() + "/" + path;
}
