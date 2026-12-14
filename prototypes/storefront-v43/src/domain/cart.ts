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

// Split integer đồng by largest remainder, breaking ties by member order.
export function allocations(people: Pick<Member, 'items'>[], offset: number) {
 const amounts = people.map(member => total(member.items))
 const gross = amounts.reduce((sum, amount) => sum + amount, 0)
 const shares = amounts.map((subtotal, i) => ({
  i, subtotal,
  off: gross ? Math.floor(subtotal * offset / gross) : 0,
  rest: gross ? subtotal * offset % gross : 0,
 }))
 const left = offset - shares.reduce((sum, share) => sum + share.off, 0)
 for (const share of shares.slice().sort((a, b) => b.rest - a.rest || a.i - b.i).slice(0, left)) share.off++
 return shares.map(share => ({ ...share, net: share.subtotal - share.off }))
}
