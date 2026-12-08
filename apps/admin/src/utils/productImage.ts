/** Resolve a persisted API-relative product image path to its public API-host URL. */
export function resolveAdminProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === "string" ? imagePath.trim() : "";
  if (
    !path.startsWith("uploads/products/") ||
    path.includes("\\") ||
    path.split("/").includes("..")
  ) return "";

  const apiBase = (import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api")
    .replace(/\/+$/, "");
  const apiOrigin = apiBase.replace(/\/api$/i, "");
  return apiOrigin + "/" + path;
}
