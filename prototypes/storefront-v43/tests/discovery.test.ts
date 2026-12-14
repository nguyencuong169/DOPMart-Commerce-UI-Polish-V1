import assert from 'node:assert/strict'
import test from 'node:test'
import { combos, newProducts } from '../src/domain/catalog.ts'
import { newFilter, shelfOptions } from '../src/domain/shelf.ts'
import { comboPricing } from '../src/domain/comboPricing.ts'
import { localStorefront } from '../src/services/storefront.ts'
import { hashFor, resolvePage, categoryRoutes } from '../src/storefront/router.ts'

test('the new arrivals shelf matches home and accepts existing shared URLs', () => {
 assert.equal(hashFor('shelf', newFilter), '#san-pham?loc=moi')
 for (const url of ['san-pham?loc=moi','san-pham-moi']) {
  const { view, i } = resolvePage(url)
  assert.equal(view,'shelf')
  assert.equal(i, newFilter)
  assert.deepEqual(localStorefront.products(0, Number(i), {}), newProducts)
 }
 assert.deepEqual(localStorefront.products(1,0,{}), newProducts)
 assert.deepEqual(shelfOptions.map(o=>o.value).sort(), [...categoryRoutes.keys(),newFilter])
 categoryRoutes.forEach((url,i)=>assert.equal(resolvePage(url).i,i))
})
test('offers, voucher codes, bundles and individual bundles stay shareable', () => {
 for (const [id, path] of [[2,'khuyen-mai'],[4,'combo'],[5,'voucher']] as const) {
  assert.equal(hashFor('shop',id),'#'+path)
  assert.equal(resolvePage(path).view,'shop')
  assert.equal(resolvePage(path).i,id)
 }
 for (const c of combos) assert.equal(resolvePage(c.key).view,'combo')
})
test('each bundle reconciles with current retail prices and exact total', () => {
 for (const c of combos) {
  const { retail, saving, lines }=comboPricing(c)
  assert.equal(lines.reduce((sum,l)=>sum+l.price,0), c.price)
  assert.equal(lines.reduce((sum,l)=>sum+l.discount,0), saving)
  assert.equal(retail,c.originalPrice ?? c.price)
  assert.ok(lines.every(l=>l.discount>=0 && l.price>=0))
  if (c.key==='combo-4') {
   assert.equal(saving,12000)
   assert.deepEqual(lines.map(l=>l.price),[11800,24400,17700,10100])
  }
  if (c.key==='combo-7') assert.equal(saving,0)
 }
})
test('rounding with repeated products preserves the final đồng', () => {
 const { lines } = comboPricing({parts:[3,3,3],price:30001})
 assert.deepEqual(lines.map(l=>l.price),[10000,10000,10001])
})
