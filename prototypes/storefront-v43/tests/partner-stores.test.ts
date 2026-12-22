import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, catalog, liveIds, liveUnitOptions, registerLivePartnerProduct } from "../src/domain/catalog.ts"
import { fetchPartnerProduct, fetchPartnerMenu, fetchPartnerStore, fetchPartnerStores, readPartnerStore, samePartnerOffer } from '../src/services/partnerStores.ts'

const meal = {
 id: 'bep-banh', name: 'Bánh nhà làm', category: 'snacks', price: 54000,
 inventory: { quantity: 23, availableQuantity: 17 },
 units: [
  { id: 'box-six', name: 'Hộp 6 cái', price: 54000, multiplier: 6, isDefault: true },
  { id: 'single', name: 'Cái', price: 10000, multiplier: 1, imagePath: '/uploads/products/bep-banh/single.webp' },
 ],
}
const booth = {
 id: 'bep/nha', name: 'Bếp nhà', availability: 'open', isOpenNow: true,
 dailyHours: '08:00–16:00', activeProductCount: 12, availableProductCount: 9, previewProducts: [meal],
}
test('partner stores show the exact smallest sale unit and actual API artwork/price/inventory', () => {
 const store = readPartnerStore(booth, 'https://example.test/api')
 assert.equal(store.activeProductCount, 12)
 assert.equal(store.availableProductCount, 9)
 assert.equal(store.menu.length, 1) // Counts do not imply that the complete menu was returned.
 const [dish] = store.menu
 assert.equal(dish.unit, 'Cái')
 assert.equal(dish.unitId, 'single')
 assert.equal(dish.defaultSale?.id, 'box-six')
 assert.equal(dish.price, 10000)
 assert.equal(dish.multiplier, 1)
 assert.equal(dish.available, 17)
 assert.equal(dish.onHand, 17) // add flow uses unreserved base-unit stock
 assert.equal(dish.image, 'https://example.test/uploads/products/bep-banh/single.webp')
 assert.equal(samePartnerOffer({...dish, available: 16}, dish), true)
 for (const change of [{id:'other'}, {unitId:'box-six'}, {unit:'Hộp'}, {price:12000}, {multiplier:6}]) {
  assert.equal(samePartnerOffer({...dish, ...change}, dish), false)
 }
})
test('paused, outside hours and mismatched open states cannot expose buyable offers', () => {
 for (const store of [{...booth, availability: 'paused'}, {...booth, availability: 'outside_hours'}, {...booth, isOpenNow: false}]) {
  const parsed = readPartnerStore(store)
  assert.equal(parsed.isOpenNow, false)
  assert.equal(parsed.availableProductCount, 0)
  assert.equal(parsed.menu[0].available, 0)
 }
})
test('live partner endpoints preserve empty, closed and failure states without demo fallback', async () => {
 const requests: string[] = []
 const api = async (input: RequestInfo | URL, options?: RequestInit) => {
  requests.push(String(input))
  assert.equal(options?.cache, 'no-store')
  return Response.json(String(input).endsWith('/bep%2Fnha') ? booth : [booth, {...booth,id:'old', availability:'archived'}])
 }
 assert.equal((await fetchPartnerStores('/api/', api)).length, 1)
 assert.equal((await fetchPartnerStore('/api', booth.id, api)).id, booth.id)
 assert.deepEqual(requests, ['/api/partner-stores','/api/partner-stores/bep%2Fnha'])
 assert.deepEqual(await fetchPartnerStores('/api', async () => Response.json([])), [])
 await assert.rejects(fetchPartnerStores('/api', async () => new Response(null, { status: 503 })), /Chưa kết nối/)
 await assert.rejects(fetchPartnerStores('/api', async () => Response.json({rows:[booth]})), /chưa hợp lệ/)
 await assert.rejects(fetchPartnerStore('/api', 'wrong', async () => Response.json(booth)), /không còn hoạt động/)
 await assert.rejects(fetchPartnerStore('/api', booth.id, async () => new Response(null,{status:404})), /không còn hoạt động/)
})

test('full partner menu requests all products from the selected shop and preserves the ninth exact unit', async () => {
 const products = Array.from({length: 9}, (_, index) => ({...meal, id:'meal-'+index}))
 const menu = await fetchPartnerMenu('/api', booth.id, async input => {
  assert.equal(input, '/api/partner-stores/bep%2Fnha?fullMenu=1')
  return Response.json({...booth,activeProductCount:9,availableProductCount:9,previewProducts:products})
 })
 assert.equal(menu.menu.length,9)
 assert.equal(menu.menu[8].id,'meal-8')
 assert.equal(menu.menu[8].unitId,'single')
})

test('partner detail lookup verifies exact seller and preserves its units in an open catalog', async () => {
 const seller = { id:'bep-nha', name:'Bếp nhà', isOpenNow:true }
 const existing = {...meal,id:'already-on-shelf',partnerStore:seller}
 const newRaw = {...meal,id:'late-item',partnerStore:seller}
 const read = (raw:unknown) => async () => Response.json(raw)
 await assert.rejects(fetchPartnerProduct('/api','other','late-item',read(newRaw)),/không còn thuộc/)
 await assert.rejects(fetchPartnerProduct('/api',seller.id,'wrong-id',read(newRaw)),/không còn thuộc/)
 await assert.rejects(fetchPartnerProduct('/api',seller.id,'late-item',read({...newRaw,partnerStore:{...seller,isOpenNow:false}})),/chưa nhận đơn/)
 const known = await fetchPartnerProduct('/api',seller.id,existing.id,read(existing))
 const listed = await fetchPartnerProduct('/api',seller.id,'late-item',async (input,init) => {
  assert.equal(input,'/api/products/late-item')
  assert.equal(init?.cache,'no-store')
  return Response.json(newRaw)
 })
 activateLiveCatalog({products:[known],categories:[{id:'snacks',name:'Snack'}]})
 try {
  const previous = [...liveIds]
  assert.equal(registerLivePartnerProduct(listed,'other'),null)
  const id = registerLivePartnerProduct(listed,seller.id)
  assert.notEqual(id,null)
  assert.deepEqual(liveIds,[...previous,id])
  assert.equal(registerLivePartnerProduct(listed,seller.id),id)
  assert.deepEqual(liveUnitOptions(id!).map(k=>catalog[k].unitKey),['single','box-six'])
  assert.equal(catalog[previous[0]].sourceId,existing.id)
 } finally { activateLiveCatalog(null) }
})
