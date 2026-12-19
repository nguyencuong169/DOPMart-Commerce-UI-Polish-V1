import assert from 'node:assert/strict'
import {test} from 'node:test'
import {clearRecentViews,readRecentViews,rememberRecentView} from '../src/domain/recentViews.ts'

test('V43 latest views are deduplicated, bounded and clearable',()=>{
 const map=new Map<string,string>()
 const storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)}}
 for(let i=0;i<15;i++)rememberRecentView(storage,'sku-'+i)
 rememberRecentView(storage,'sku-5')
 rememberRecentView(storage,'https://example.test')
 const recent=readRecentViews(storage)
 assert.equal(recent.length,12)
 assert.equal(recent[0],'sku-5')
 assert.equal(recent.filter(id=>id==='sku-5').length,1)
 clearRecentViews(storage)
 assert.deepEqual(readRecentViews(storage),[])
})
