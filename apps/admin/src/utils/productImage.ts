import { productDisplayPath } from '../../../product-image-path';
import { revisedProductImageUrl } from '../../../product-image-revision';
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function resolveApiOrigin(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim()
    .replace(/\/+$/, "") || "/api";
  const host = typeof window !== "undefined" && window.location ? window.location.hostname : "";
  if (host) {
    try {
      const parsed = new URL(raw);
      if (LOCAL_HOSTS.has(parsed.hostname) && !LOCAL_HOSTS.has(host)) {
        return parsed.pathname.replace(/\/+$/, "").replace(/\/api$/i, "");
      }
    } catch {
      // Relative path
    }
  }
  return raw.replace(/\/api$/i, "");
}

/** Resolve a persisted API-relative product image path to its public API-host URL. */
export function resolveAdminProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === "string" ? imagePath.trim() : "";
  if (
    !path.startsWith("uploads/products/") ||
    path.includes("\\") ||
    path.split("/").includes("..")
  ) return "";

  return revisedProductImageUrl(resolveApiOrigin() + "/" + productDisplayPath(path),path);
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
