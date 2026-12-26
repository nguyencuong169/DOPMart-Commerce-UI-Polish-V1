import { reactive } from 'vue';

// The DB/file name stays fixed. A successful upload in this browser changes
// only the rendered URL so Vue refreshes a previously mounted thumbnail.
const revisions = reactive(new Map<string, string>());
export function recordProductImageReplacement(path: unknown) {
  if (typeof path !== 'string' || !/^uploads\/products\/[^/]+\/cover\.(?:webp|png|jpg)$/.test(path)) return;
  revisions.set(path, Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
}
export function revisedProductImageUrl(url: string, path: string): string {
  const revision = revisions.get(path);
  return revision ? url + (url.includes('?') ? '&' : '?') + 'rev=' + revision : url;
}
