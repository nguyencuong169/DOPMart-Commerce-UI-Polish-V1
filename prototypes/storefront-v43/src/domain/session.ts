import { knownItem, catalogState, legacyPurchaseId } from './catalog.ts'
import type { CartItems, Member } from './cart.ts'

export interface Group {
 id: string
 name: string
 projectId?: string
 deadline?: number
 queue?: Member[]
 responses?: Record<string,{revision:number;name:string;accepted:boolean}>
 status?: string
 revision?: number
 guest?: boolean
 guestId?: string
 locked?: boolean
 until?: number
 active: number
 members: Member[]
 voucher: string
}
export interface Post {
 id: string
 type: string
 title: string
 body: string
 contact: string
 created: number
 until: number
 ended?: boolean
}
export interface Order {
 id: string
 created: number
 phase: number
 group: string
 qty: number
 net: number
 code: string
 discount: number
 splits: { who: string; net: number; off: number; lines: { id: string; n: number; name: string; unit: string; price: number }[] }[]
 shops: { name: string; rows: string[] }[]
}
export interface Session {
 favorites: string[]
 recent: string[]
 places: string[]
 updates: { label:string; target:string; at:number }[]
 personal: CartItems
 otherGroups: Group[]
 group: Group | null
 inGroup: boolean
 posts: Post[]
 hiddenAds: number[]
 orders: Order[]
 ordered: Record<string, number>
 voucher: string
}

const key = () => catalogState==='demo'?'dopmart.preview.1':'dopmart.v43.api.1'
const record = (value: unknown): value is Record<string, unknown> =>
 typeof value === 'object' && value !== null && !Array.isArray(value)

function items(value: unknown,migrate=false): CartItems {
 if (!record(value)) return {}
 return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => {
  const [id, n] = entry
  return knownItem(id) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 99
 }).map(([id,n])=>[migrate?legacyPurchaseId(id):id,n]))
}

function group(value: unknown,migrate=false): Group | null {
 if (!record(value) || typeof value.name !== 'string' || !Array.isArray(value.members)) return null
 const members = value.members.filter(m => record(m) && typeof m.name === 'string')
  .map(m => ({ ...m, items: items(m.items,migrate) })) as Member[]
 if (!members.length) return null
 const active = typeof value.active === 'number' && members[value.active] ? value.active : 0
 const queue = Array.isArray(value.queue) ? value.queue.filter(m => record(m) && typeof m.name === 'string' && typeof m.who === 'string' && Number.isSafeInteger(m.revision))
  .map(m=>({...m,items:items(m.items,migrate)})).filter(m=>Object.keys(m.items).length) as Member[] : []
 return { ...value, queue, name: value.name, id: typeof value.id === 'string' ? value.id : '',
  voucher: typeof value.voucher === 'string' ? value.voucher : '', members, active }
}

export function decodeSession(value: unknown): Session {
 const saved = record(value) ? value : {}
 const migrateUnits=catalogState==='ready'&&saved.unitCart!==true
 const current = group(saved.group,migrateUnits)
 const strings = (values:unknown) => Array.isArray(values) ? values.filter((s):s is string=> typeof s==='string' && s.length<=100) : []
 return {
  favorites:strings(saved.favorites).filter(knownItem),
  recent:strings(saved.recent).slice(0,5),
  places:strings(saved.places).slice(0,3),
  updates:Array.isArray(saved.updates)?saved.updates.filter(v=>record(v)&&typeof v.label==='string'&&typeof v.target==='string'&&Number.isFinite(v.at)).slice(0,30):[],
  personal: items(saved.personal,migrateUnits),
  otherGroups: Array.isArray(saved.otherGroups) ? saved.otherGroups.map(value=>group(value,migrateUnits)).filter(g => g !== null) : [],
  group: current,
  inGroup: Boolean(current && saved.inGroup === true),
  posts: catalogState==='demo' && Array.isArray(saved.posts) ? saved.posts.filter(p =>
   record(p) && typeof p.title === 'string' && typeof p.type === 'string'
    && typeof p.body === 'string' && typeof p.contact === 'string') as Post[] : [],
  hiddenAds: catalogState==='demo' && Array.isArray(saved.hiddenAds) ? saved.hiddenAds.filter(Number.isInteger) as number[] : [],
  orders: Array.isArray(saved.orders) ? saved.orders.filter(o => record(o) && typeof o.id === 'string'
   && /^DOP-[0-9A-F]{8}$/.test(o.id) && Array.isArray(o.splits) && Array.isArray(o.shops)) as Order[] : [],
  ordered: record(saved.ordered) ? Object.fromEntries(Object.entries(saved.ordered)
   .filter((entry): entry is [string, number] => {
    const [id, count] = entry
    return knownItem(id) && typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
   })) : {},
  voucher: typeof saved.voucher === 'string' ? saved.voucher : '',
 }
}

export function readSession(isolated: boolean): Session {
 if (!isolated) {
  try { return decodeSession(JSON.parse(window.localStorage.getItem(key()) ?? 'null')) } catch { /* Storage is optional. */ }
 }
 return decodeSession(null)
}

export function writeSession(session: Session): boolean {
 try {
  window.localStorage.setItem(key(), JSON.stringify(catalogState==='ready'?{...session,unitCart:true}:session))
  return true
 } catch {
  return false
 }
}
