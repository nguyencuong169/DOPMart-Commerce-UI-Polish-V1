import assert from 'node:assert/strict'
import { test } from 'node:test'
import { productStudioFrame } from '../src/domain/productStudio.ts'

test('single Red Bull can and single yogurt cups use their exact original files, not pack art',()=>{
 for(const [sku,file] of [['04990','can.jpg'],['05823','cup.jpg'],['13828','cup.jpg']]){
  const base='https://example.test/uploads/products/sku-'+sku+'/'
  const single=productStudioFrame('sku-'+sku,base+file)
  assert.equal(single?.src,base+file)
  assert.match(single?.style.clipPath??'',/^polygon\(/)
  assert.equal(productStudioFrame('sku-'+sku,base+'staff-photo.webp'),undefined)
 }
 assert.equal(productStudioFrame('sku-05823','/uploads/products/sku-13828/cup.jpg'),undefined)
 const pack='/uploads/products/sku-05823/studio-product.webp'
 assert.equal(productStudioFrame('sku-05823',pack)?.src,pack)
})

test('180 ml milk single packs use verified transparent API assets only for matching SKU and path',()=>{
 for(const sku of ['sku-00058','sku-00355']){
  const current='https://api.example.test/uploads/products/'+sku+'/box.webp'
  const frame=productStudioFrame(sku,current)
  assert.equal(frame?.src,current)
  assert.equal(frame?.style.clipPath,undefined)
  assert.equal(productStudioFrame(sku,current.replace('/box.webp','/staff-photo.webp')),undefined)
  assert.equal(productStudioFrame(sku,undefined),undefined)
 }
 assert.equal(productStudioFrame('sku-00362','/uploads/products/sku-00355/box.webp'),undefined)
})

test('known legacy milk JPEGs are clipped while still using the exact API path',()=>{
 for(const sku of ['sku-00058','sku-00355','sku-00362']){
  const url='https://api.example.test/uploads/products/'+sku+'/box.jpg'
  const legacy=productStudioFrame(sku,url)
  assert.equal(legacy?.src,url)
  assert.match(legacy?.style.clipPath??'',/^polygon\(/)
  const canonical=productStudioFrame(sku,url.replace('box.jpg','box.webp'))
  assert.equal(canonical?.src,url.replace('box.jpg','box.webp'))
  assert.equal(canonical?.style.clipPath,undefined)
  assert.equal(productStudioFrame(sku,url.replace('box.jpg','staff.jpg')),undefined)
 }
 assert.equal(productStudioFrame('sku-00362','https://api.example.test/uploads/products/sku-00058/box.jpg'),undefined)
})
