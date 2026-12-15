// Official carton visuals. The SKU, rather than a name or array index,
// distinguishes the two volumes and the plain/less-sugar recipes.
const artworkBySku = new Map([
 ['sku-00058', new URL('../assets/catalog/th-true-milk-khong-duong-180.png', import.meta.url).href],
 ['sku-00355', new URL('../assets/catalog/th-true-milk-it-duong-180.png', import.meta.url).href],
 ['sku-00362', new URL('../assets/catalog/th-true-milk-it-duong-110.png', import.meta.url).href],
])

export const catalogArtwork = (sku:string,source?:string) =>
 !source||source.endsWith('/uploads/products/'+sku+'/box.jpg')?artworkBySku.get(sku)??source:source

// The original seed reused regular Red Bull's pack/carton photo for Extra.
// Retain its exact can photo unless the back office provides a different image.
export const unitArtwork=(sku:string,source?:string,base?:string)=>
 sku==='sku-07617'&&/\/uploads\/products\/sku-07617\/(?:pack.webp|carton.jpg)$/.test(source??'')?base:source??base
