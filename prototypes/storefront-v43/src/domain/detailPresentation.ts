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
 const facts = lines.map(s => s.trim()).filter(s => s && !measure.test(s) && !packaging.test(s))
 const copy = facts.slice(0, 2).join(' ')
 return {
  led,
  // Desktop shows the whole SKU description, with the same package sentences removed.
  fullDescription: facts.join(' '),
  description: zoo ? 'Kẹo dẻo hình thú, vị trái cây chua ngọt.'
   : milk && name.includes('it duong') ? 'Sữa tươi tiệt trùng ít đường, vị thanh nhẹ.'
   : bull ? 'Nước tăng lực vị ngọt, ngon hơn khi uống lạnh.' : copy,
 }
}

/** Compact desktop edge text; the button still exposes the full name. */
export function compactAdjacentLabel(label: string): string {
 const key=plain(label)
 if (/\bth true milk\b/.test(key)) {
  const amount=compactMeasure(label)
  return amount ? 'Milk '+amount : 'True Milk'
 }
 if (/\bzoo jelly\b/.test(key)) return 'Zoo Jelly'
 if (/\bred bull\b/.test(key)) return 'Red Bull'
 return label
}

// The poster is decorative; the accessible product name remains the full h1.
export function detailDepthLines(shortName: string): string[] {
 const words = shortName.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu) ?? []
 const keys = words.map(plain)
 const qualifiers = [
  ['it','duong'],['khong','duong'],['co','duong'],['nguyen','chat'],
  ['keo','deo'],['sua','tuoi'],['nuoc','tang','luc'],['vi'],
 ]
 const units = /^(?:ml|cl|kg|mg|g|l|lit|lon|hop|goi|tui|chai|loc|vi|thung)$/i
 const identity = words.filter((word, i) => {
  if (/^\d/.test(word) || units.test(keys[i])) return false
  return !qualifiers.some(phrase=>phrase.some((_, offset)=>
   phrase.every((token, j)=>keys[i-offset+j]===token)))
 })
 const selected = identity.length ? identity : words
 const accents = new Set(['o long','viet quat','tra xanh','khoai tay','bi do','mat ong','bo sua',
  'chanh bac ha','dau bac ha','chanh day','muoi ot','trung muoi'])
 const lines:string[] = []
 for(let i=0;i<selected.length&&lines.length<2;){
  const length = [3,2].find(n=>accents.has(plain(selected.slice(i,i+n).join(' ')))
   && i+n<=selected.length) ?? 1
  lines.push(selected.slice(i,i+length).join(' ').toLocaleUpperCase('vi'))
  i+=length
 }
 return lines
}

export function detailDepthWidth(line: string): number {
 // Conservative natural width in em, used only to shrink long identities.
 return Math.max(1,[...plain(line).toUpperCase()].reduce((width,c)=>
  width+(/[MW]/.test(c)?1.05:/[I1'’ -]/.test(c)?.48:.85),0))
}

export function adjacentProductId(ids: readonly number[], current: number, direction: number) {
 const index = ids.indexOf(current)
 return ids.length > 1 && index >= 0 ? ids[(index + direction % ids.length + ids.length) % ids.length] : undefined
}
