import { catalog, type Combo } from './catalog.ts'

/** The bundle has one selling price. Compare with today's individual prices,
 * then assign the savings by value, largest remainder first. Keep the totals
 * exact even for repeated SKUs, free items and prices not divisible by 100. */
export function comboPricing(combo: Pick<Combo, 'parts' | 'price'>) {
 const items = combo.parts.map(id => catalog[id])
 const retail = items.reduce((sum, p) => sum + p.price, 0)
 const saving = retail - combo.price
 const quantum = saving % 100 === 0 && items.every(item => item.price % 100 === 0) ? 100 : 1
 const units = Math.abs(saving) / quantum
 const amounts = items.map((item, index) => {
  const numerator = units * (retail ? item.price : 1)
  const divisor = retail || items.length
  return { index, share: Math.floor(numerator / divisor), remainder: numerator % divisor }
 })
 const extra = units - amounts.reduce((sum, row) => sum + row.share, 0)
 const ranked = [...amounts].sort((a,b) => b.remainder - a.remainder)
 for (const row of ranked.slice(0, extra)) row.share++
 const lines = items.map((item, i) => {
  const discount = amounts[i].share * quantum * Math.sign(saving)
  return { item, discount, price: item.price - discount }
 })
 return { retail, saving, lines }
}
