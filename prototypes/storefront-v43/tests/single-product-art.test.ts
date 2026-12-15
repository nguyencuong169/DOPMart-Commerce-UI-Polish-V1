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
 assert.match(productStudioFrame('sku-05823','/uploads/products/sku-05823/packshot.webp')?.src??'',/05823\.webp$/)
})
