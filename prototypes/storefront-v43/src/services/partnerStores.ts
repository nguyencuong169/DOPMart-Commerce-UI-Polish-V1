import { parseLiveCatalog, type LiveProduct } from './liveCatalog.ts'

export type PartnerAvailability = 'open' | 'paused' | 'outside_hours' | 'archived'
export interface PartnerDish {
 id: string
 name: string
 unit: string
 unitId?: string
 price: number
 oldPrice?: number
 image?: string
 available: number
 onHand: number
 multiplier: number
 defaultSale?: { id: string; name: string; price: number; multiplier: number }
}
export interface PartnerStore {
 id: string
 name: string
 tagline: string
 description: string
 ownerName: string
 contactInfo: string
 dailyHours?: string
 availability: PartnerAvailability
 isOpenNow: boolean
 selfFulfilled?: boolean
 activeProductCount: number
 availableProductCount: number
 menu: PartnerDish[]
}
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown): string => typeof x === 'string' ? x.trim() : ''
const count = (x: unknown): number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0
const statuses = new Set<unknown>(['open','paused','outside_hours','archived'])

export function readPartnerStore(raw: unknown, base = '/api'): PartnerStore {
 if (!record(raw) || !text(raw.id) || !text(raw.name) || !statuses.has(raw.availability) || !Array.isArray(raw.previewProducts)) {
  throw Error('Dữ liệu gian hàng chưa hợp lệ.')
 }
 const availability = raw.availability as PartnerAvailability
 const isOpenNow = availability === 'open' && raw.isOpenNow === true
 return {
  id: text(raw.id), name: text(raw.name), tagline: text(raw.tagline), description: text(raw.description),
  ownerName: text(raw.ownerName), contactInfo: text(raw.contactInfo), dailyHours: text(raw.dailyHours) || undefined,
  availability, isOpenNow, selfFulfilled:raw.selfFulfilled===true, activeProductCount: count(raw.activeProductCount),
  availableProductCount: isOpenNow ? count(raw.availableProductCount) : 0,
  menu: parseLiveCatalog(raw.previewProducts, [], base).products.filter(p => p.category !== 'combo').map(p => ({
   id: p.id, name: p.name, unit: p.unit, unitId: p.saleUnits[0]?.id, price: p.price, oldPrice: p.oldPrice, image: p.image,
   available: isOpenNow ? p.available : 0, onHand: isOpenNow ? p.onHand : 0,
   multiplier: p.multiplier, defaultSale: p.saleUnits.find(u => u.isDefault) ?? p.saleUnits[0],
  })),
 }
}

async function getPartnerData(base: string, path: string, request: typeof fetch) {
 const res = await request(base.replace(/\/$/,'') + '/partner-stores' + path, {
  headers: { Accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000),
 })
 if (!res.ok) throw Error(res.status === 404 ? 'Gian hàng không còn hoạt động.' : 'Chưa kết nối được gian hàng. Hãy thử lại.')
 return res.json() as Promise<unknown>
}
export async function fetchPartnerStores(base: string, request = fetch): Promise<PartnerStore[]> {
 const raw = await getPartnerData(base, '', request)
 if (!Array.isArray(raw)) throw Error('Danh sách gian hàng chưa hợp lệ.')
 return raw.map(row => readPartnerStore(row, base)).filter(store => store.availability !== 'archived')
}
export async function fetchPartnerStore(base: string, id: string, request = fetch): Promise<PartnerStore> {
 return readPartnerStoreDetail(base, id, false, request)
}
export async function fetchPartnerMenu(base: string, id: string, request = fetch): Promise<PartnerStore> {
 return readPartnerStoreDetail(base, id, true, request)
}
async function readPartnerStoreDetail(base: string, id: string, fullMenu: boolean, request: typeof fetch): Promise<PartnerStore> {
 const store = readPartnerStore(await getPartnerData(base, '/' + encodeURIComponent(id) + (fullMenu ? '?fullMenu=1' : ''), request), base)
 if (store.id !== id || store.availability === 'archived') throw Error('Gian hàng không còn hoạt động.')
 return store
}
export function samePartnerOffer(current: PartnerDish, previous: PartnerDish): boolean {
 return current.id === previous.id && current.unitId === previous.unitId && current.unit === previous.unit
  && current.multiplier === previous.multiplier && current.price === previous.price
}

export async function fetchPartnerProduct(base: string, storeId: string, productId: string, request = fetch): Promise<LiveProduct> {
 const response = await request(base.replace(/\/$/,'') + '/products/' + encodeURIComponent(productId), {
  headers: { Accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000),
 })
 if (!response.ok) throw Error(response.status === 404 ? 'Món không còn được niêm yết.' : 'Chưa mở được chi tiết món. Hãy thử lại.')
 const [product] = parseLiveCatalog([await response.json()], [], base).products
 if (!product || product.id !== productId || product.category === 'combo' || product.partnerStore?.id !== storeId)
  throw Error('Món không còn thuộc gian hàng này.')
 if (product.partnerStore.isOpenNow !== true) throw Error('Gian hàng chưa nhận đơn.')
 return product
}
