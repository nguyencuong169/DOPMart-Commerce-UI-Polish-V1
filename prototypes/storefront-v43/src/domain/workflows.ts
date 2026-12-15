import { knownItem, itemFor } from './catalog.ts'
import type { CartItems, Member } from './cart.ts'
import type { Group, Order } from './session.ts'

export function reviewOrder(order: Order, basket: CartItems) {
 const quantities: CartItems = {}
 const notes = new Set<string>()
 for (const person of order.splits) for (const line of person.lines) {
  const { id, unit, price, name, n } = line
  if (!knownItem(id) || !Number.isInteger(n) || n < 1 || itemFor(id).unit !== unit) {
   notes.add(name + ' · Quy cách không còn bán')
   continue
  }
  const current = itemFor(id)
  if (current.price !== price) notes.add(name + ' · Giá đã thay đổi')
  const room = 99 - (basket[id] ?? 0)
  const desired = (quantities[id] ?? 0) + n
  if (desired > room) notes.add(name + ' · Giới hạn 99 phần trong giỏ')
  if (room > 0) quantities[id] = Math.min(room, desired)
 }
 return { quantities, notes: [...notes] }
}

// A handoff link is not a shared live cart. Only approved parts are billed.
export function groupCheckoutStage(group: Group | null, now: number) {
 if (!group) return 'personal'
 if (group.guest) return (group.until ?? 0) > now ? 'member' : 'member-expired'
 if (group.queue?.length) return 'review'
 return group.locked ? 'checkout' : 'lock'
}

export function queuePart(group: Group, member: Member) {
 if (!member.who || !member.revision || group.guest || group.locked) return false
 const before = group.queue ?? []
 const latest = Math.max(group.responses?.[member.who]?.revision ?? 0,
  ...[...before,...group.members].filter(m => m.who === member.who).map(m => m.revision ?? 0))
 if (member.revision <= latest) return false
 group.queue = [...before.filter(m => m.who !== member.who), member]
 return true
}

export function decidePart(group: Group, member: Member, accepted: boolean) {
 const who = member.who
 if (!who || !member.revision || group.guest || group.locked ||
    !group.queue?.some(m => m.who === who && m.revision === member.revision)) return false
 if (accepted) {
  const index = group.members.findIndex(m => m.who === who)
  if (index === -1) group.members.push(member)
  else group.members[index] = member
 }
 group.queue = group.queue.filter(m => m.who !== who)
 group.responses ??= {}
 group.responses[who] = { revision:member.revision, name:member.name, accepted }
 return true
}

export function renewSession(group: Group, next: string) {
 group.projectId ??= group.id
 for (const m of group.members) { m.items = {}; delete m.revision; delete m.who }
 Object.assign(group,{id:next,locked:false,until:0,deadline:0,active:0,voucher:'',queue:[],responses:{}})
}

export function recentValue(values: string[], input: string, limit = 5) {
 const text = input.trim()
 return text ? [text,...values.filter(v => v.toLowerCase() !== text.toLowerCase())].slice(0,limit) : values
}
