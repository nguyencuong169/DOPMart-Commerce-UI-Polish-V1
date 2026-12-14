import { test } from 'node:test'
import assert from 'node:assert/strict'
import {localStorefront as repo} from '../src/services/storefront.ts'
import {catalog,knownItem} from '../src/domain/catalog.ts'
test('collection contract returns known and distinct items',()=>{
 for(let i=0;i<5;i++){
  const items=repo.products(i,0,{})
  assert.ok(items.length>0)
  assert.ok(items.every(id=>knownItem(String(id))))
  assert.equal(items.length,new Set(items).size)
 }
})
test('category and order ranking stay separate',()=>{
 assert.ok(repo.products(0,3,{}).every(id=>catalog[Number(id)].cat===3))
 assert.deepEqual(repo.products(3,0,{1:20,2:30}),[2,1])
 assert.deepEqual(repo.products(0,999,{}),[])
})
