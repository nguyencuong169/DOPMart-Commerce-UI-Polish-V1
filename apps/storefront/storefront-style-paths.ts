import { normalizePath } from "vite";

export function storefrontModuleId(id: string) {
  return normalizePath(id.replaceAll("\\", "/"));
}

/** Vite IDs use forward slashes even when Node resolves a Windows directory. */
export function storefrontSfcPath(src: string, id: string) {
  const root = storefrontModuleId(src).replace(/\/$/, "") + "/";
  const file = storefrontModuleId(id);
  const inside = /^[a-z]:\//i.test(root)
    ? file.toLowerCase().startsWith(root.toLowerCase())
    : file.startsWith(root);
  if (!inside || !file.endsWith(".vue")) return;
  return file.slice(root.length);
}
