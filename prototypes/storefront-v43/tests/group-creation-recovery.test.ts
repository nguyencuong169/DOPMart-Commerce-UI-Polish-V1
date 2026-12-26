import assert from 'node:assert/strict'
import test from 'node:test'
import { createLiveCommerce } from '../src/services/liveCommerce.ts'
const accessKey='dop_customer_access_token'
const pending='dopmart.group.create.pending.'
const draft={name:'QA group',durationMinutes:60}
function cache(values:Record<string,string>={}):Storage{
 return {get length(){return Object.keys(values).length},getItem:(key:string)=>values[key]??null,
 setItem:(key:string,value:string)=>{values[key]=value},removeItem:(key:string)=>{delete values[key]},
 clear:()=>{for(const key of Object.keys(values))delete values[key]},key:(index:number)=>Object.keys(values)[index]??null}
}
test('V43 retries the same room after response loss, reload, and another account signs in',async()=>{
 const auth=cache({[accessKey]:'owner-token'})
 const tab=cache()
 const calls:{owner:string,body:any}[]=[]
 const request:typeof fetch=async(path,init)=>{
  const token=(init?.headers as Record<string,string>).Authorization
  const owner=token==='Bearer owner-token'||token==='Bearer renewed-token'?'group-qa-owner':'group-qa-other'
  if(String(path).endsWith('/profile'))return Response.json({id:owner})
  assert.equal(path,'/api/commerce/group-orders')
  assert.equal(init?.method,'POST')
  const body=JSON.parse(String(init?.body))
  calls.push({owner,body})
  if(calls.length===1)throw Error('Lost response after commit')
  return Response.json({inviteCode:owner+'-'+body.key})
 }
 let c=createLiveCommerce('/api',auth,request,tab)
 await assert.rejects(c.groupCreate(draft),/Lost response/)
 const first=calls[0].body
 assert.match(first.key,/^[0-9a-f-]{36}$/i)
 assert.equal(first.durationMinutes,60)
 assert.equal(JSON.parse(tab.getItem(pending+'group-qa-owner')!).key,first.key)
 auth.setItem(accessKey,'other-token')
 c=createLiveCommerce('/api',auth,request,tab)
 assert.equal(await c.loadPendingGroupCreate(),null)
 await c.groupCreate({name:'Other',durationMinutes:15})
 assert.notEqual(calls[1].body.key,first.key)
 assert.equal(tab.getItem(pending+'group-qa-other'),null)
 // Same identity under a renewed token, and a new service instance (reload).
 auth.setItem(accessKey,'renewed-token')
 c=createLiveCommerce('/api',auth,request,tab)
 assert.deepEqual(await c.loadPendingGroupCreate(),first)
 const result=await c.groupCreate({name:'Different draft',durationMinutes:30})
 assert.deepEqual(calls[2].body,first)
 assert.equal(result.inviteCode,'group-qa-owner-'+first.key)
 assert.equal(tab.getItem(pending+'group-qa-owner'),null)
 await c.groupCreate(draft)
 assert.notEqual(calls[3].body.key,first.key)
 assert.equal(tab.getItem(pending+'group-qa-owner'),null)
 assert.equal(auth.getItem('dop_remote_guest_cart'),null)
})
test('V43 does not send creation with a new token after an asynchronous stale profile',async()=>{
 const auth=cache({[accessKey]:'owner-token'})
 const tab=cache()
 const requests:string[]=[]
 const c=createLiveCommerce('/api',auth,async(path)=>{
  requests.push(String(path))
  auth.setItem(accessKey,'new-token')
  return Response.json({id:'old-owner'})
 },tab)
 await assert.rejects(c.groupCreate(draft),/Phiên đăng nhập/)
 assert.deepEqual(requests,['/api/commerce/profile'])
 assert.equal(tab.length,0)
})
test('V43 keeps a committed but stale-session or stale-view operation recoverable',async()=>{
 const auth=cache({[accessKey]:'owner-token'})
 const tab=cache()
 let current=true
 let stale=true
 let firstKey=''
 const c=createLiveCommerce('/api',auth,async(path,init)=>{
  if(String(path).endsWith('/profile'))return Response.json({id:'group-qa-stale'})
  const {key}=JSON.parse(String(init?.body))
  if(stale){firstKey=key;current=false}
  else assert.equal(key,firstKey)
  return Response.json({inviteCode:'room'})
 },tab)
 await assert.rejects(c.groupCreate(draft,()=>current),/Customer session changed/)
 assert.equal(JSON.parse(tab.getItem(pending+'group-qa-stale')!).key,firstKey)
 current=true;stale=false
 await c.groupCreate({name:'Retry',durationMinutes:30},()=>current)
 assert.equal(tab.getItem(pending+'group-qa-stale'),null)
})
test('V43 expires only the token that received unauthorized and sends no create if identity unverified',async()=>{
 const auth=cache({[accessKey]:'expired-token'}), tab=cache()
 const calls:string[]=[]
 const c=createLiveCommerce('/api',auth,async(path)=>{
  calls.push(String(path))
  return new Response(null,{status:401})
 },tab)
 await assert.rejects(c.groupCreate(draft),{status:401})
 assert.deepEqual(calls,['/api/commerce/profile'])
 assert.equal(auth.getItem(accessKey),null)
 assert.equal(tab.length,0)
})
