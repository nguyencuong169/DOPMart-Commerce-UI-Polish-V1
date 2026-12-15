// Campaign media is intentionally independent of product availability.
export const pepsiHeroArtwork = new URL('../assets/catalog/pepsi-330.webp', import.meta.url).href

// Official carton visuals. The SKU, rather than a name or array index,
// distinguishes the two volumes and the plain/less-sugar recipes.
const artworkBySku = new Map([
 ['sku-00058', new URL('../assets/catalog/th-true-milk-khong-duong-180.png', import.meta.url).href],
 ['sku-00355', new URL('../assets/catalog/th-true-milk-it-duong-180.png', import.meta.url).href],
 ['sku-00362', new URL('../assets/catalog/th-true-milk-it-duong-110.png', import.meta.url).href],
])

export const catalogArtwork = (sku: string) => artworkBySku.get(sku)
