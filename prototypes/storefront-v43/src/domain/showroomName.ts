import type { Product } from './catalog.ts'

// Shelf captions are presentation only. Keep the original names for detail,
// search and orders, and don't rewrite staff-edited catalog names.
const captions = new Map([
 ['Lốc 4 sữa TH true Milk không đường 180ml','TH true MILK không đường'],
 ['Lốc 4 hộp sữa TH true Milk ít đường 180ml','TH true MILK ít đường'],
 ['Lốc 4 hộp sữa TH true Milk ít đường 110ml','TH true MILK ít đường'],
 ['Lô 6 nước tăng lực Red Bull lon 250ml','Red Bull'],
 ['Xúc xích tiệt trùng Ponnie heo gói 4 cây x 70g','Xúc xích Ponnie'],
 ['Kẹo gum không đường Lotte Xylitol Lime Mint hũ 55.1g','Xylitol chanh bạc hà'],
 ['Snack Oishi tôm cay đặc biệt','Oishi tôm cay đặc biệt'],
 ['Snack Oishi bắp ngọt','Oishi bắp ngọt'],
 ['Snack Oishi bí đỏ bò nướng','Oishi bí đỏ bò nướng'],
 ['Snack Oishi tôm cay','Oishi tôm cay'],
 ['Snack Oishi phô mai','Oishi phô mai'],
 ['Marine Boy King tảo biển','Marine Boy tảo biển'],
 ['Snack Poca bắp xóc bơ','Poca bắp xóc bơ'],
 ['Snack cua Poca tảo biển','Poca cua tảo biển'],
 ['Xúc xích heo Ponnie','Xúc xích Ponnie'],
 ['Kẹo dẻo Zoo Jelly','Zoo Jelly'],
 ['Kẹo dẻo Boom đào','Boom đào'],
 ['Kẹo dẻo Boom dâu','Boom dâu'],
 ['Kẹo dẻo Boom nho','Boom nho'],
 ['Bánh gạo Orion An tảo biển','Orion An tảo biển'],
 ['Bánh gạo Ichi','Ichi'],
 ['Lotte Xylitol chanh bạc hà','Xylitol chanh bạc hà'],
 ['Lotte Xylitol việt quất','Xylitol việt quất'],
 ['Lotte Xylitol dâu bạc hà','Xylitol dâu bạc hà'],
 ['Lotte Xylitol Cool','Xylitol Cool'],
 ['Cool Air bạc hà khuynh diệp','Cool Air khuynh diệp'],
])

export function showroomName(product:Pick<Product,'name'|'sourceId'>) {
 return (product.sourceId&&captions.get(product.name))||product.name
}

// Milk cartons can share a caption. Keep only the size in the secondary
// price row, including on mobile, so 110 ml and 180 ml remain distinguishable.
export function showroomSize(product:Pick<Product,'name'|'sourceId'|'baseUnit'|'unit'>) {
 if(!product.sourceId||!/^TH true MILK ít đường$/i.test(showroomName(product)))return
 const ml=(product.unit||product.baseUnit||product.name).match(/(\d+)\s*ml\b/i)?.[1]
    ??product.baseUnit?.match(/(\d+)\s*ml\b/i)?.[1]
    ??product.name.match(/(\d+)\s*ml\b/i)?.[1]
 return ml?`${ml} ml`:undefined
}

/** The showroom caption describes the actual selected sale unit. */
export function showroomSaleUnit(product:Pick<Product,'unit'|'multiplier'>) {
 const unit=product.unit.trim()
 const head=unit.match(/^[\p{L}]+/u)?.[0]?.toLocaleLowerCase('vi')
 if(!head)return unit
 return (product.multiplier??1)>1?`${head} ${product.multiplier}`:head
}
