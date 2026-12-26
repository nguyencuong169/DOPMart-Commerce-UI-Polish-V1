// Only the existing API product image receives an optional derivative hint.
// The original path and unit identity are not changed; mutable SKU covers
// never use a thumbnail. Server fallback is the exact original image.
export function productThumbnailUrl(source:string|undefined,width:320|640):string|undefined {
 if(!source)return;
 try {
  const path=new URL(source,'https://local.invalid').pathname;
  const relative=path.slice('/uploads/products/'.length);
  if(!path.startsWith('/uploads/products/')||!(/\.(?:webp|png|jpe?g)$/i.test(relative))
   ||relative.split('/').some(p=>!p||p.startsWith('.'))||/[\s,\\%#]/.test(relative)
   ||/^cover\.(?:webp|png|jpe?g)$/i.test(relative.split('/').pop()??'')
   ||/[?&]w=/.test(source)||source.includes('#'))return;
  return source+(source.includes('?')?'&':'?')+'w='+width;
 } catch{return;}
}
export function productThumbnailSrcset(source:string|undefined):string|undefined {
 const small=productThumbnailUrl(source,320),large=productThumbnailUrl(source,640);
 return small&&large?`${small} 320w, ${large} 640w`:undefined;
}
export const PRODUCT_CARD_SIZES = '(min-width: 1700px) 280px, (min-width: 1024px) 224px, (min-width: 640px) 240px, 44vw';
export const COMBO_CARD_SIZES = '(min-width: 1024px) 200px, 40vw';
export const COMPACT_PRODUCT_SIZES = '128px';
