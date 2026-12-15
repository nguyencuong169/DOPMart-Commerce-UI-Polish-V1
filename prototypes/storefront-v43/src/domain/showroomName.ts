import type { Product } from './catalog.ts'

const legacyNames = new Map([
 ['Lốc 4 sữa TH true Milk không đường 180ml','TH true MILK không đường'],
 ['Lốc 4 hộp sữa TH true Milk ít đường 180ml','TH true MILK ít đường'],
 ['Lốc 4 hộp sữa TH true Milk ít đường 110ml','TH true MILK ít đường'],
 ['Lô 6 nước tăng lực Red Bull lon 250ml','Red Bull'],
 ['Xúc xích tiệt trùng Ponnie heo gói 4 cây x 70g','Xúc xích heo Ponnie'],
 ['Kẹo gum không đường Lotte Xylitol Lime Mint hũ 55.1g','Xylitol Lime Mint'],
])

// Shorten known old shelf copy, not the name stored in the catalog or used for search.
export function showroomName(product:Pick<Product,'name'|'sourceId'|'baseUnit'>, includeMilkSize=true) {
 const name=(product.sourceId&&legacyNames.get(product.name))||product.name
 const milkName=/^TH true MILK (?:ít đường|không đường)$/i.test(name)
 const size=includeMilkSize&&milkName?(product.baseUnit??product.name).match(/(\d+)\s*ml\b/i)?.[1]:undefined
 return size?`${name} ${size} ml`:name
}
