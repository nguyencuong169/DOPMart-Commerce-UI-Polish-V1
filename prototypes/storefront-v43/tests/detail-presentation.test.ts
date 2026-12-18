import test from 'node:test'
import assert from 'node:assert/strict'
import { adjacentLabel, adjacentProductId, compactAdjacentLabel, detailDepthLines, detailDepthWidth, detailPresentation } from '../src/domain/detailPresentation.ts'

test('neighbor labels distinguish the matching milk names without repeating a volume', () => {
 const large = {id:1,name:'TH true MILK ít đường',unit:'Hộp 180 ml'}
 const small = {id:2,name:'TH true MILK ít đường',unit:'Hộp 110ml'}
 assert.equal(adjacentLabel(large,[small,large]),'TH true MILK ít đường 180ml')
 assert.equal(adjacentLabel(small,[small,large]),'TH true MILK ít đường 110ml')
 assert.equal(adjacentLabel({...small,name:small.name+' 110ml'},[large]),'TH true MILK ít đường 110ml')
 assert.equal(adjacentLabel({...small,name:'Sữa',defaultSale:{id:'pack',name:'Lốc 4 hộp 110ml',price:5,multiplier:4}}, []),'Sữa 110ml')
})

test('labels and arrow destinations wrap together and omit missing items', () => {
 const list=[11,2,14]
 assert.equal(adjacentProductId(list,2,-1),11)
 assert.equal(adjacentProductId(list,2,1),14)
 assert.equal(adjacentProductId(list,14,1),11)
 assert.equal(adjacentProductId(list,11,2),14)
 assert.equal(adjacentProductId(list,11,-5),2)
 assert.equal(adjacentProductId([2],2,1),undefined)
 assert.equal(adjacentProductId(list,99,-1),undefined)
})

test('descriptions skip pack-dependent clauses and stage names use the short product identity', () => {
 assert.equal(detailPresentation({name:'Trà',desc:'Lốc 6 lon 250ml. Vị trà thanh mát.'}).description,'Vị trà thanh mát.')
 assert.equal(detailPresentation({name:'TH true MILK ít đường',desc:'Hộp 180ml.'}).led,'TRUE MILK')
})

test('depth poster splits known names and drops generic packaging without losing accents', () => {
 const lines=(name:string)=>detailDepthLines(detailPresentation({name,desc:''}).led)
 assert.deepEqual(lines('Red Bull 250ml'),['RED','BULL'])
 assert.deepEqual(lines('TH true MILK ít đường 180ml'),['TRUE','MILK'])
 assert.deepEqual(lines('Kẹo dẻo Zoo Jelly'),['ZOO','JELLY'])
 assert.deepEqual(lines('Trà Ô Long ít đường 250 ml'),['TRÀ','Ô LONG'])
 assert.deepEqual(lines('Kẹo dẻo Haribo Gói 80g'),['HARIBO'])
 assert.deepEqual(lines('Oishi'),['OISHI'])
 assert.ok(detailDepthWidth('WWW')>detailDepthWidth('III'))
})

test('desktop arrows keep the two matching milk sizes distinguishable in 72 pixels', () => {
 assert.equal(compactAdjacentLabel('TH true MILK ít đường 110ml'),'Milk 110ml')
 assert.equal(compactAdjacentLabel('TH true MILK ít đường 180ml'),'Milk 180ml')
 assert.equal(compactAdjacentLabel('Kẹo dẻo Zoo Jelly Gói 100g'),'Zoo Jelly')
})

test('desktop full description keeps every SKU sentence but drops package claims', () => {
 const p=detailPresentation({name:'Snack Oishi',desc:'Giòn tan, vị tôm cay. Gói 40g. Hợp ăn xế cùng đồng nghiệp. Thùng 24 gói.'})
 assert.equal(p.fullDescription,'Giòn tan, vị tôm cay. Hợp ăn xế cùng đồng nghiệp.')
 assert.equal(detailPresentation({name:'Red Bull',desc:'Lon 250ml.'}).fullDescription,'')
})
