import test from 'node:test'
import assert from 'node:assert/strict'
import { createClassifiedsApi } from '../src/services/classifieds.ts'

const draft = {type:'Cần bán',title:'Bàn phím',body:'Còn mới',contact:'Hà - tầng 3',detail:'300.000đ'}
test('all board operations use the authenticated API with opaque IDs and exact payloads', async () => {
 const calls: unknown[][] = []
 const api = createClassifiedsApi({ token:()=> 'user-a', expire:()=> assert.fail('not expired'),
  account: async (...args)=>{calls.push(args);return {ok:true}} })
 await api.list('user-a')
 await api.create('user-a',draft,'draft-key')
 await api.edit('user-a','x/y',2,draft)
 await api.change('user-a','x/y',3,'renew')
 await api.report('user-a','x/y','Tin trùng lặp')
 await api.restore('user-a')
 await api.comment('user-a','x/y','Mình lấy nhé')
 await api.comment('user-a','x/y','Cảm ơn','c/1')
 await api.likeComment('user-a','x/y','c/1')
 assert.deepEqual(calls,[
  ['/classifieds','GET',undefined], ['/classifieds','POST',{...draft,requestId:'draft-key'}],
  ['/classifieds/x%2Fy','PATCH',{...draft,version:2}], ['/classifieds/x%2Fy/renew','POST',{version:3}],
  ['/classifieds/x%2Fy/report','POST',{reason:'Tin trùng lặp'}], ['/classifieds/restore','POST',undefined],
  ['/classifieds/x%2Fy/comments','POST',{body:'Mình lấy nhé'}], ['/classifieds/x%2Fy/comments','POST',{body:'Cảm ơn',parentId:'c/1'}],
  ['/classifieds/x%2Fy/comments/c%2F1/like','POST',{}],
 ])
})
test('rejects stale sessions before write and discards responses after account switch', async () => {
 let token = 'A', calls = 0
 const api = createClassifiedsApi({token:()=>token,expire:()=>{},account:async()=>{calls++;token='B';return {entries:[]}}})
 await assert.rejects(api.list('B'), /Phiên đăng nhập/)
 assert.equal(calls,0)
 await assert.rejects(api.list('A'), /Phiên đăng nhập/)
 assert.equal(calls,1)
 await assert.rejects(api.create('A',draft,'id'), /Phiên đăng nhập/)
 assert.equal(calls,1)
})
test('401 expires only the captured session; outages never fabricate a board', async () => {
 const expired: (string|null)[] = []
 let error = Object.assign(Error('expired'),{status:401})
 const api=createClassifiedsApi({token:()=> 'A',expire:key=>expired.push(key),account:async()=>{throw error}})
 await assert.rejects(api.list('A'), /expired/)
 assert.deepEqual(expired,['A'])
 error=Object.assign(Error('offline'),{status:503})
 await assert.rejects(api.list('A'), /offline/)
 assert.deepEqual(expired,['A'])
})
test('the per-account listing limit keeps its own message, plain rate limits stay generic', async () => {
 const limit = Object.assign(Error('Thử lại sau ít phút.'),{status:429,detail:'Bạn đang có 10 tin hiển thị. Kết thúc hoặc xóa bớt tin trước khi đăng thêm.'})
 const rate = Object.assign(Error('Thử lại sau ít phút.'),{status:429,detail:'ThrottlerException: Too Many Requests'})
 const make = (failure: Error) => createClassifiedsApi({token:()=> 'user-a',expire:()=>{},account:async()=>{throw failure}})
 await assert.rejects(make(limit).create('user-a',draft,'k'),(error: Error & {status?: number})=>error.status===429&&/10 tin hiển thị/.test(error.message))
 await assert.rejects(make(rate).create('user-a',draft,'k'),(error: Error)=>error.message==='Thử lại sau ít phút.')
})
