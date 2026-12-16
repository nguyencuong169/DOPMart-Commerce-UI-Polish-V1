import { plain, type Product } from './catalog.ts'

const measure = /\b\d+(?:[.,]\d+)?\s*(?:ml|cl|kg|mg|g|l|lít)\b/iu
const packaging = /\b(?:lốc|vỉ|thùng|hộp|lon|chai|gói|túi|khay)\s*\d|\b\d+\s*(?:hộp|lon|chai|gói|túi)\b/iu
const compactMeasure = (text: string) => text.match(measure)?.[0].replace(/\s+/g, '')
type LabelItem = Pick<Product, 'id' | 'name' | 'unit' | 'defaultSale' | 'baseUnit'>
const packFor = (product: LabelItem) => product.defaultSale?.name || product.baseUnit || product.unit
const stem = (text: string) => plain(text.replace(measure, '').replace(/[\s·-]+$/, '')).replace(/\s+/g, ' ')

export function adjacentLabel(product: LabelItem, items: readonly LabelItem[]): string {
 const pack = packFor(product)
 const amount = compactMeasure(pack) ?? compactMeasure(product.unit)
 const peers = items.filter(peer => peer.id !== product.id && stem(peer.name) === stem(product.name))
 const collides = peers.some(peer => compactMeasure(packFor(peer)) === amount)
 const suffix = collides ? pack : (amount || pack)
 const name = collides ? product.name.replace(measure, '').trim() : product.name
 return suffix && (collides || !measure.test(name)) && !plain(name).endsWith(plain(suffix)) ? name + ' ' + suffix : name
}

export function detailPresentation(product: Pick<Product, 'name' | 'desc'>) {
 const name = plain(product.name)
 const zoo = /\bzoo jelly\b/.test(name)
 const milk = /\bth true milk\b/.test(name)
 const bull = /\bred bull\b/.test(name)
 const led = zoo ? 'ZOO JELLY' : milk ? 'TRUE MILK' : bull ? 'RED BULL' :
  product.name.replace(measure, '').trim().toLocaleUpperCase('vi')
 // Catalog descriptions belong to the SKU, not to a sale unit. Skip any
 // sentence that promises a specific package rather than rewriting its facts.
 const lines = product.desc.match(/[^.!?]+(?:[.!?]+|$)/gu) ?? []
 const copy = lines.map(s => s.trim()).filter(s => s && !measure.test(s) && !packaging.test(s)).slice(0, 2).join(' ')
 return {
  led, tone: zoo ? 'amber' : milk ? 'milk' : bull ? 'bull' : 'default',
  description: zoo ? 'Kẹo dẻo hình thú, vị trái cây chua ngọt.'
   : milk && name.includes('it duong') ? 'Sữa tươi tiệt trùng ít đường, vị thanh nhẹ.'
   : bull ? 'Nước tăng lực vị ngọt, ngon hơn khi uống lạnh.' : copy,
 }
}

export function adjacentProductId(ids: readonly number[], current: number, direction: -1 | 1) {
 const index = ids.indexOf(current)
 return ids.length > 1 && index >= 0 ? ids[(index + ids.length + direction) % ids.length] : undefined
}
