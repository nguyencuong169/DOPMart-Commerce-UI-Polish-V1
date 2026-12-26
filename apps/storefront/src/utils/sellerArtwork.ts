import { revisedProductImageUrl } from '../../../product-image-revision';
/** Use only first-party uploaded artwork from the correct account surface. */
export function sellerArtworkUrl(raw: unknown, kind: 'logo'|'product', apiBase: string): string {
  if (typeof raw !== 'string') return '';
  const path = raw.replace(/^\//,'');
  if (!/^uploads\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)+$/.test(path) ||
      path.split('/').some(segment=>segment==='.' || segment==='..') ||
      !/\.(?:jpe?g|webp|png)$/i.test(path)) return '';
  const folders = kind === 'product' ? ['uploads/products/'] : ['uploads/partner-stores/','uploads/products/'];
  return folders.some(prefix=>path.startsWith(prefix)) ? revisedProductImageUrl(apiBase.replace(/\/api\/?$/i,'') + '/' + path,path) : '';
}
