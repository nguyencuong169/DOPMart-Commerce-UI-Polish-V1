import { catalog, comboDisplayParts, type Combo } from './catalog.ts'

/** The bundle has one selling price. Compare with today's individual prices,
 * then assign the savings by value, largest remainder first. Keep the totals
 * exact even for repeated SKUs, free items and prices not divisible by 100. */
export function comboPricing(combo: Pick<Combo, 'parts' | 'price' | 'quantities' | 'displayParts' | 'lineTotals'>) {
 const items = combo.parts.map(id => catalog[id])
 const counts=combo.quantities??items.map(()=>1)
 const subtotals=items.map((p,i)=>(combo.quantities?p.defaultSale?.price??p.basePrice??p.price:p.price)*counts[i])
 const retail = subtotals.reduce((sum, price) => sum + price, 0)
 const saving = retail - combo.price
 // Live offers include the checkout allocation, which can use different
 // discounts per component. Preserve proportional estimates for older payloads.
 if(combo.lineTotals){
  const prices=combo.lineTotals
  const lines=comboDisplayParts(combo).map((id,i)=>({
   item:catalog[id],quantity:counts[i],retail:subtotals[i],price:prices[i],discount:subtotals[i]-prices[i]
  }))
  return {retail,saving,lines}
 }
 const quantum = saving % 100 === 0 && subtotals.every(price => price % 100 === 0) ? 100 : 1
 const units = Math.abs(saving) / quantum
 const amounts = subtotals.map((price, index) => {
  const numerator = units * (retail ? price : 1)
  const divisor = retail || items.length
  return { index, share: Math.floor(numerator / divisor), remainder: numerator % divisor }
 })
 const extra = units - amounts.reduce((sum, row) => sum + row.share, 0)
 const ranked = [...amounts].sort((a,b) => b.remainder - a.remainder)
 for (const row of ranked.slice(0, extra)) row.share++
 const lines = comboDisplayParts(combo).map((id, i) => {
  const item=catalog[id]
  const discount = amounts[i].share * quantum * Math.sign(saving)
  return { item, quantity:counts[i], retail:subtotals[i], discount, price: subtotals[i] - discount }
 })
 return { retail, saving, lines }
}
