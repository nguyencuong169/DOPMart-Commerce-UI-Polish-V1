import { itemFor } from './catalog.ts'

export type CartItems = Record<string, number>
export interface Member {
 name: string
 items: CartItems
 who?: string
 revision?: number
}

export function total(items: CartItems, prices = true): number {
 return Object.entries(items).reduce((sum, [id, quantity]) => sum + quantity * (prices ? itemFor(id).price : 1), 0)
}

/** Demo-only basket estimate. Live commerce always uses the API quote. */
export function voucherEligibleTotal(items: CartItems): number {
 return Object.entries(items).reduce((sum,[id,quantity])=>{
  const item=itemFor(id)
  return item.parts||item.partnerStore||(item.originalPrice!=null&&item.originalPrice>item.price)
   ?sum:sum+item.price*quantity
 },0)
}

// Split integer đồng by largest remainder, breaking ties by member order.
export function allocations(people: Pick<Member, 'items'>[], offset: number, voucherOnly = false) {
 const amounts = people.map(member => total(member.items))
 const eligible=people.map((member,i)=>voucherOnly?voucherEligibleTotal(member.items):amounts[i])
 const gross = eligible.reduce((sum, amount) => sum + amount, 0)
 offset=Math.min(gross,Math.max(0,offset))
 const shares = amounts.map((subtotal, i) => ({
  i, subtotal,
  off: gross ? Math.floor(eligible[i] * offset / gross) : 0,
  rest: gross ? eligible[i] * offset % gross : 0,
 }))
 const left = offset - shares.reduce((sum, share) => sum + share.off, 0)
 for (const share of shares.slice().sort((a, b) => b.rest - a.rest || a.i - b.i).slice(0, left)) share.off++
 return shares.map(share => ({ ...share, net: share.subtotal - share.off }))
}
