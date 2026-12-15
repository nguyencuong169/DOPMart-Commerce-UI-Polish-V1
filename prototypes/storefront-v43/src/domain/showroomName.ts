import type { Product } from './catalog.ts'

// Keep the actual catalog name, including merchant updates. Add the size to
// the three otherwise ambiguous short milk labels, not to custom names.
export function showroomName(product:Pick<Product,'name'|'sourceId'|'baseUnit'>, includeMilkSize=true) {
 const milkName=/^TH true MILK (?:ít đường|không đường)$/i.test(product.name)
 const size=includeMilkSize&&milkName?product.baseUnit?.match(/(\d+)\s*ml\b/i)?.[1]:undefined
 return size?`${product.name} ${size} ml`:product.name
}
