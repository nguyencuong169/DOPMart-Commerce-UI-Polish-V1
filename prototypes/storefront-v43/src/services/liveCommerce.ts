import type { PrepaidCard, PrepaidPlan, PrepaidPurchase, PrepaidSelection, PrepaidWallet } from '../domain/prepaid.ts'
import { voucherKey, type VoucherCatalog, type VoucherCatalogOffer } from '../domain/voucherCatalog.ts'
import { subscribeNotificationEvents } from '../../../../apps/realtime-notifications.ts'
import { readGuestCart, writeGuestCart } from '../../../../apps/storefront/src/utils/guestCart.ts'
import { createId } from '../../../../apps/storefront/src/utils/createId.ts'
import { createGroupWithRecovery, hasPendingGroupCreate, pendingGroupCreate, type GroupDraft } from '../../../../apps/storefront/src/utils/groupCreationIntent.ts'
import { changeWishlist, validWishlist, type WishRow } from '../../../../apps/storefront/src/utils/wishlistRecovery.ts'
import { CUSTOMER_ACCESS_TOKEN_KEY } from '../../../../apps/storefront/src/utils/customerSession.ts'
import { resolveApiBaseUrl } from '../../../../apps/storefront/src/utils/apiBase.ts'
import type { CartItem } from '../../../../apps/storefront/src/types/index.ts'
import type { RebuyCartLine, RebuyLine, RebuyProduct } from '../domain/rebuy.ts'
import type { Combo, Product } from '../domain/catalog.ts'

type ServerLine = { productId:string; unitId?:string; quantity:number; unitMultiplier?:number }

export const liveSessionEvent = 'dop-v43-customer-session'
// The bell owns the authenticated SSE connection; wallet panels share its invalidation.
export const liveWalletEvent = 'dop-v43-wallet-refresh'

export const liveApiBase = (configured?: string) => resolveApiBaseUrl(configured)
export function liveLine(item: Product|Combo) {
 if(!item.sourceId)throw Error('Sản phẩm này chỉ có trong demo.')
 const productId=item.sourceId
 const unitId='unitKey' in item ? item.unitKey??'' : ''
 if(unitId.startsWith('legacy-'))throw Error('Quy cách này chưa thể đặt hàng.')
 const stock=Math.min(99, item.available??0)
 const id=unitId?productId+':'+unitId:productId
 return {id,productId,unitId,unitMultiplier:'multiplier' in item?item.multiplier??1:1,unitName:item.unit,unitPrice:item.price,stock}
}

function assertAvailable(item:Product|Combo,line:ReturnType<typeof liveLine>,selected:number,otherUnits:number) {
 if(selected>line.stock||('onHand' in item&&item.onHand!==undefined&&selected*line.unitMultiplier+otherUnits>item.onHand)){
  throw Error('Không đủ tồn kho cho quy cách này.')
 }
}

export function createLiveCommerce(base:string, storage:Storage, request=fetch, groupStorage?:Storage) {
 const token=()=>storage.getItem(CUSTOMER_ACCESS_TOKEN_KEY)
 function setToken(value:string|null){
  if(value!==token()){wishOwner=null;wishIds.clear();++wishVersion}
  if(value) storage.setItem(CUSTOMER_ACCESS_TOKEN_KEY,value)
  else storage.removeItem(CUSTOMER_ACCESS_TOKEN_KEY)
  if(typeof window!=='undefined')window.dispatchEvent(new Event(liveSessionEvent))
 }
 function expire(key:string|null){if(key&&key===token())setToken(null)}
 async function requestJson<T>(path:string,method='GET',body?:unknown,key=token()):Promise<T>{
  const fileUpload=body instanceof FormData
  const res=await request(base+path,{
   method,cache:'no-store',redirect:'error',
   headers:{Accept:'application/json',...(key?{Authorization:'Bearer '+key}:{}),...(body===undefined||fileUpload?{}:{'Content-Type':'application/json'})},
   body:body===undefined?undefined:fileUpload?body:JSON.stringify(body),signal:AbortSignal.timeout(8000),
  })
  if(!res.ok){
   const detail=await res.json().catch(()=>null)
   const voucherMessage=['VOUCHER_WALLET_LIMIT','VOUCHER_ACCOUNT_LIMIT','VOUCHER_UNAVAILABLE','VOUCHER_NO_BENEFIT','VOUCHER_MINIMUM_NOT_MET','VOUCHER_NOT_FOUND','VOUCHER_PAUSED','VOUCHER_NOT_STARTED','VOUCHER_EXPIRED','VOUCHER_EXHAUSTED','VOUCHER_SCOPE','VOUCHER_DAILY_LIMIT','VOUCHER_LOGIN_REQUIRED','VOUCHER_CAMPAIGN_CONFIGURATION'].includes(detail?.code)&&typeof detail?.message==='string'
   // Reasons an order cannot go through are worded by the API so the shopper learns what to fix.
   const orderReason=['INSUFFICIENT_STOCK','PRODUCT_UNAVAILABLE','STORE_CLOSED','INVALID_GROUP_NAME'].includes(detail?.code)&&typeof detail?.message==='string'
   const message=voucherMessage||orderReason?detail.message:res.status===401?'Thông tin đăng nhập không hợp lệ hoặc phiên đã hết hạn.':
    res.status===429?'Thử lại sau ít phút.':res.status===409?'Dữ liệu đã thay đổi hoặc thao tác chưa thực hiện được.':
    res.status===400?(
     ['VOUCHER_NO_BENEFIT','VOUCHER_MINIMUM_NOT_MET'].includes(detail?.code)&&typeof detail.message==='string'
      ?detail.message:'Kiểm tra lại thông tin, số lượng hoặc mã giảm giá.'
    ):
    res.status===404?'Không tìm thấy dữ liệu.':'Chưa kết nối được API. Hãy thử lại.'
   throw Object.assign(new Error(message),{status:res.status,detail:detail?.message,code:orderReason||voucherMessage?detail.code:undefined,
    sellerStoreId:typeof detail?.sellerStoreId==='string'?detail.sellerStoreId:undefined})
  }
  return res.json() as Promise<T>
 }
 function api<T>(path:string,key:string,method='GET',body?:unknown){
  return requestJson<T>('/commerce'+path,method,body,key)
 }
 function account(path:string,method='GET',body?:unknown){
  const key=token()
  if(!key)throw Object.assign(Error('Vui lòng đăng nhập.'),{status:401})
  return api<any>(path,key,method,body)
 }
 // Read the verified customer ID with the captured bearer. Retried creation
 // belongs to that ID even after a reload or a renewed login.
 async function groupOwner(key:string) {
  const profile=await api<{id?:string}>('/profile',key)
  if(token()!==key||typeof profile.id!=='string'||!profile.id)throw Error('Phiên đăng nhập đã thay đổi.')
  return profile.id
 }
 async function groupCreate<T=any>(draft:GroupDraft, stillCurrent:()=>boolean=()=>true):Promise<T>{
  const key=token()
  if(!key)throw Object.assign(Error('Vui lòng đăng nhập.'),{status:401})
  try{
   const owner=await groupOwner(key)
   return await createGroupWithRecovery<T>(draft,{
    owner, current:()=>token()===key&&stillCurrent(), createKey:createId, storage:groupStorage,
    submit:pending=>api<T>('/group-orders',key,'POST',pending),
   })
  }catch(e){
   if((e as {status?:number}).status===401)expire(key)
   throw e
  }
 }
 async function loadPendingGroupCreate(){
  if(!hasPendingGroupCreate(groupStorage))return null
  const key=token()
  if(!key)return null
  try{return pendingGroupCreate(await groupOwner(key),groupStorage)}
  catch(e){if((e as {status?:number}).status===401)expire(key);return null}
 }
 async function sellerRequest<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const key=token()
  if(!key)throw Object.assign(Error('Vui lòng đăng nhập.'),{status:401})
  try{
   const result=await requestJson<T>(path,method,body,key)
   if(token()!==key)throw Error('Phiên đăng nhập đã thay đổi.')
   return result
  }catch(e){
   const error=e as Error&{status?:number;detail?:unknown}
   if(error.status===401)expire(key)
   if(typeof error.detail==='string'&&[400,403,404,409,413].includes(error.status??0)){
    throw Object.assign(new Error(error.detail),{status:error.status})
   }
   throw e
  }
 }
 async function authenticate(mode:string,body:{name?:string;email:string;password:string}){
  if (mode==='register')await requestJson('/customer/register','POST',body,null)
  const {token:key}=await requestJson<{token:string}>('/customer/login','POST',body,null)
  setToken(key)
  const guest=readGuestCart(storage)
  const unchecked:string[]=[]
  // Preserve exact sale units. Leave failed rows in the guest cart; never erase a row before its write succeeds.
  if(guest.length){
   const rows=await api<ServerLine[]>('/cart',key)
   let remaining=[...guest]
   for(const row of guest){
    if(!row.productId)continue
    const unitId=row.unitId??''
    const before=rows.find(x=>x.productId===row.productId&&(x.unitId||'')===unitId)?.quantity??0
    try{
     await api('/cart/'+encodeURIComponent(row.productId),key,'PUT',{unitId,quantity:Math.min(99,before+row.qty)})
    }catch{continue}
    if(!before&&row.checked===false)unchecked.push(row.id)
    remaining=remaining.filter(r=>r.id!==row.id)
    writeGuestCart(storage,remaining)
   }
  }
  return unchecked
 }
 async function logout(){
  await account('/logout','POST')
  setToken(null)
 }
 async function cartRows(){
  const key=token()
  return key?api<any[]>('/cart',key):readGuestCart(storage).map(r=>({...r,quantity:r.qty}))
 }
 function setGuestCartChecks(ids:ReadonlySet<string>){
  if(!token())writeGuestCart(storage,readGuestCart(storage).map(row=>({...row,checked:ids.has(row.id)})))
 }
 async function setQuantity(row:{productId:string;unitId?:string},quantity:number){
  const unitId=row.unitId??'',key=token()
  if(key)return api('/cart/'+encodeURIComponent(row.productId),key,'PUT',{unitId,quantity})
  const rows=readGuestCart(storage)
  writeGuestCart(storage,rows.flatMap(r=>r.productId===row.productId&&(r.unitId??'')===unitId
   ?quantity?[{...r,qty:quantity}]:[]:[r]))
 }
 async function groupEvents(id:string,signal:AbortSignal,onEvent:(kind:'sync'|'heartbeat')=>void){
  const key=token()
  if(!key)return
  const res=await request(base+'/commerce/group-orders/'+encodeURIComponent(id)+'/events',{
   headers:{Accept:'text/event-stream',Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal,
  })
  if(!res.ok||!res.body)throw Error('Chưa kết nối được cập nhật nhóm.')
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer=''
  try{
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    buffer+=value
    let at
    while((at=buffer.search(/\r?\n\r?\n/))>=0){
     const end=buffer.slice(at).match(/^\r?\n\r?\n/)![0].length
     const event=buffer.slice(0,at).match(/^data:\s*(.+)$/m)?.[1]
     buffer=buffer.slice(at+end)
     if(event){const kind=JSON.parse(event).kind;if(kind==='sync'||kind==='heartbeat')onEvent(kind)}
    }
    if(buffer.length>65536)throw Error('Dữ liệu sự kiện không hợp lệ.')
   }
  }finally{await reader.cancel().catch(()=>{})}
 }
 async function count(){
  const key=token()
  return key?(await api<ServerLine[]>('/cart',key)).reduce((n,x)=>n+x.quantity,0)
    :readGuestCart(storage).reduce((n,x)=>n+x.qty,0)
 }
 async function add(item:Product|Combo, qty:number, expectedSession?:string){
  const line=liveLine(item)
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Số lượng không hợp lệ.')
  const key=token()
  if(expectedSession!==undefined&&key!==expectedSession)throw Error('Phiên mua hàng đã thay đổi.')
  if(key){
   const rows=await api<ServerLine[]>('/cart',key)
   const before=rows.find(x=>x.productId===line.productId&&(x.unitId||'')===line.unitId)?.quantity??0
   const after=before+qty
   const otherUnits=rows.filter(x=>x.productId===line.productId&&(x.unitId||'')!==line.unitId)
    .reduce((used,x)=>used+x.quantity*(x.unitMultiplier??1),0)
   assertAvailable(item,line,after,otherUnits)
   await api('/cart/'+encodeURIComponent(line.productId),key,'PUT',{unitId:line.unitId,quantity:after})
   return rows.reduce((n,x)=>n+x.quantity,0)+qty
  }
  const rows=readGuestCart(storage)
  const before=rows.find(x=>x.id===line.id)?.qty??0
  const otherUnits=rows.filter(x=>x.productId===line.productId&&x.id!==line.id)
   .reduce((used,x)=>used+x.qty*(x.unitMultiplier??1),0)
  assertAvailable(item,line,before+qty,otherUnits)
  const next:CartItem={...line,qty:before+qty,checked:true}
  writeGuestCart(storage,[...rows.filter(x=>x.id!==line.id),next])
  const saved=readGuestCart(storage)
  if(saved.find(x=>x.id===line.id)?.qty!==next.qty)throw Error('Trình duyệt không lưu được giỏ. Hãy đăng nhập rồi thử lại.')
  return saved.reduce((n,x)=>n+x.qty,0)
 }
 // Rebuy is account-only. It must not use the browsing destination or guest cart.
 async function rebuySnapshot(session:string) {
  if(!session||token()!==session)throw Error('Phiên đăng nhập đã thay đổi.')
  const [products,cart]=await Promise.all([
   requestJson<RebuyProduct[]>('/products','GET',undefined,null),
   api<RebuyCartLine[]>('/cart',session),
  ])
  if(token()!==session)throw Error('Phiên đăng nhập đã thay đổi.')
  if(!Array.isArray(products)||!Array.isArray(cart))throw Error('Chưa tải được giá và tồn kho hiện tại.')
  return {products,cart}
 }
 async function addRebuyLine(session:string,row:RebuyLine,stillCurrent:()=>boolean) {
  if(!session||token()!==session||!stillCurrent())return 'stopped'
  const latest=await api<RebuyCartLine[]>('/cart',session)
  if(!stillCurrent()||token()!==session)return 'stopped'
  const exact=latest.find(r=>r.productId===row.productId&&(r.unitId??'')===row.unitId)
  const before=exact?.quantity??0
  if(before!==row.before||row.quantity<1||before+row.quantity>99)return 'changed'
  try{
   await api('/cart/'+encodeURIComponent(row.productId),session,'PUT',{unitId:row.unitId,quantity:before+row.quantity})
   return 'added'
  }catch(e){
   if([400,401,403,404,409,422].includes((e as {status?:number}).status??0))return 'rejected'
   // A lost response may still have committed the write. Do not send it again.
   return 'unknown'
  }
 }
 // The neutral detail button has no pressed state. Keep its baseline across
 // slides so a change in another tab cannot turn a retry into its inverse.
 let wishOwner:string|null=null, wishIds=new Set<string>(), wishVersion=0
 let wishBusy=false
 const readWishes=(key:string)=>api<WishRow[]>('/wishlist',key)
 function rememberWishes(key:string,rows:WishRow[]){
  wishOwner=key
  wishIds=new Set(rows.map(row=>row.productId))
 }
 async function wishlist(){
  const key=token(), version=++wishVersion
  if(!key)throw Error('Vui lòng đăng nhập.')
  const rows=validWishlist(await readWishes(key))
  if(token()!==key)throw Error('Phiên đã thay đổi.')
  if(version===wishVersion&&!wishBusy)rememberWishes(key,rows)
  return rows
 }
 function prepareWishlist(){
  if(token()&&wishOwner!==token()&&!wishBusy)void wishlist().catch(()=>{})
 }
 async function updateWish(key:string,id:string,remove:boolean){
  const current=()=>token()===key
  if(!current()||wishBusy)throw Error('Vui lòng kiểm tra lại danh sách yêu thích.')
  wishBusy=true
  ++wishVersion
  // Only a read barrier survives a reload. Never persist the bearer or replay a write.
  const marker='dop-v43-wish-check:'+id
  let verifyOnly=false, attempted=false
  try{verifyOnly=!remove&&sessionStorage.getItem(marker)==='1'}catch{}
  try{
   const result=await changeWishlist({
    id,current,verifyOnly,expected:remove?true:wishOwner===key?wishIds.has(id):undefined,
    read:()=>readWishes(key),
    write:method=>{
     attempted=true
     try{sessionStorage.setItem(marker,'1')}catch{}
     return api('/wishlist/'+encodeURIComponent(id),key,method)
    },
   }).catch(error=>{
    // A definite rejection did not change state. A failed preflight must keep any previous barrier.
    if(current()&&attempted){try{sessionStorage.removeItem(marker)}catch{}}
    if(current()&&error?.status===401)expire(key)
    throw error
   })
   if(!current())throw Error('Phiên đã thay đổi.')
   if(result.rows)rememberWishes(key,result.rows)
   else{
    if(wishOwner!==key)rememberWishes(key,[])
    if(result.saved)wishIds.add(id)
    else wishIds.delete(id)
   }
   if(result.rows||result.outcome==='confirmed'){
    try{sessionStorage.removeItem(marker)}catch{}
   }
   if(result.outcome==='unknown')throw Error('Chưa xác nhận được thay đổi yêu thích. Vui lòng thử lại.')
   if(result.outcome==='refreshed'&&!remove)throw Error(result.saved?'Món đã được lưu. Kiểm tra rồi thao tác lại.':'Món chưa được lưu. Kiểm tra rồi thao tác lại.')
   return result.saved
  }finally{wishBusy=false}
 }
 async function favorite(item:Product|Combo){
  const key=token()
  if(!key)return null
  return updateWish(key,liveLine(item).productId,false)
 }
 const removeFavorite=(id:string,owner:string)=>updateWish(owner,id,true)
 async function inboxRequest<T>(path:string,method='GET',body?:unknown){
  const key=token()
  if(!key)throw Error('Vui lòng đăng nhập.')
  try{return await api<T>(path,key,method,body)}
  catch(error){if((error as {status?:number}).status===401)expire(key);throw error}
 }
 function inboxEvents(onChange:()=>void){
  return subscribeNotificationEvents(async signal=>{
   const key=token()
   if(!key||signal.aborted)throw Error('Phiên thông báo đã kết thúc.')
   const response=await request(base+'/commerce/notifications/events',{
    headers:{Accept:'text/event-stream',Authorization:'Bearer '+key},
    cache:'no-store',credentials:'omit',redirect:'error',signal,
   })
   if(response.status===401&&!signal.aborted)expire(key)
   return response
  },onChange)
 }
 // Claim preview is public, sends the token in a no-store POST body, not a URL.
 const prepaidPlans=()=>requestJson<PrepaidPlan[]>('/commerce/prepaid/plans','GET',undefined,null)
 const prepaidClaimPreview=(code:string)=>requestJson<{faceValue:number}>('/commerce/prepaid/claim-preview','POST',{code},null)
 async function prepaidRequest<T>(path:string,method='GET',body?:unknown){
  const key=token()
  if(!key)throw Object.assign(Error('Vui lòng đăng nhập.'),{status:401})
  try{
   const result=await api<T>('/prepaid'+path,key,method,body)
   if(key!==token())throw Error('Phiên đăng nhập đã thay đổi.')
   return result
  }catch(e){
   const error=e as Error&{status?:number;detail?:unknown}
   if(error.status===401)expire(key)
   if(typeof error.detail==='string'&&[400,404,409,422].includes(error.status??0))throw Object.assign(new Error(error.detail),{status:error.status})
   throw e
  }
 }
 const prepaidWallet=()=>prepaidRequest<PrepaidWallet>('')
 const manageGift=(id:string,code?:string)=>prepaidRequest('/purchases/'+encodeURIComponent(id)+(code?'/rotate':'/cancel'),'POST',code?{code}:{})
 const prepaidBuy=(purchase:PrepaidSelection&{key:string})=>prepaidRequest<PrepaidPurchase>('/purchases','POST',purchase)
 const prepaidClaim=(code:string)=>prepaidRequest<PrepaidCard>('/claim','POST',{code})
 async function voucherCatalog():Promise<VoucherCatalog>{
  const owner=token()
  const [dop,partners]=await Promise.all([
   requestJson<VoucherCatalog>('/commerce/voucher-catalog'),
   requestJson<VoucherCatalogOffer[]>('/commerce/partner-voucher-catalog').catch(()=>null),
  ])
  if(token()!==owner)throw Error('Phiên đã thay đổi. Vui lòng tải lại.')
  if(!Array.isArray(partners)||partners.some(o=>!o.id||!o.partnerStoreId||!o.issuerName))return {...dop,partnerError:true}
  return {...dop,offers:[...dop.offers,...partners]}
 }
 async function writeSaved(offer:VoucherCatalogOffer,remove:boolean){
  if(offer.partnerStoreId&&(!offer.id||offer.id.startsWith('archived:')))throw Error('Mã không còn khả dụng.')
  const path=offer.partnerStoreId?'/saved-partner-vouchers/'+encodeURIComponent(offer.id!):'/saved-vouchers/'+encodeURIComponent(offer.code)
  const owner=token()
  try{await account(path,remove?'DELETE':'PUT')}
  catch(e){
   const status=(e as {status?:number}).status
   if(!owner||owner!==token()||(status&&status<500))throw e
   // A lost response may follow a committed write. Check this issuer once.
   const snapshot=await voucherCatalog()
   if(!snapshot.signedIn||(offer.partnerStoreId&&snapshot.partnerError))throw e
   const saved=snapshot.offers.some(o=>voucherKey(o)===voucherKey(offer)&&o.saved)
   if(saved===remove)throw e
  }
 }
 return {count,add,favorite,removeFavorite,wishlist,prepareWishlist,groupCreate,loadPendingGroupCreate,prepaidPlans,prepaidClaimPreview,prepaidWallet,manageGift,prepaidBuy,prepaidClaim,sellerRequest,sellerBase:base,voucherCatalog,writeSaved,rebuySnapshot,addRebuyLine,token,expire,inboxRequest,inboxEvents,authenticate,logout,account,cartRows,setGuestCartChecks,setQuantity,groupEvents}
}
