import { readGuestCart, writeGuestCart } from '../../../../apps/storefront/src/utils/guestCart.ts'
import { CUSTOMER_ACCESS_TOKEN_KEY } from '../../../../apps/storefront/src/utils/customerSession.ts'
import { resolveApiBaseUrl } from '../../../../apps/storefront/src/utils/apiBase.ts'
import type { CartItem } from '../../../../apps/storefront/src/types/index.ts'
import type { Combo, Product } from '../domain/catalog.ts'

type ServerLine = { productId:string; unitId?:string; quantity:number; unitMultiplier?:number }

export const commerceUrl = (path: string) => '/live'+path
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

export function createLiveCommerce(base:string, storage:Storage, request=fetch) {
 const token=()=>storage.getItem(CUSTOMER_ACCESS_TOKEN_KEY)
 async function api<T>(path:string,key:string,method='GET',body?:unknown):Promise<T>{
  const res=await request(base+'/commerce'+path,{
   method,cache:'no-store',redirect:'error',
   headers:{Accept:'application/json',Authorization:'Bearer '+key,...(body===undefined?{}:{'Content-Type':'application/json'})},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000),
  })
  if(res.status===401)throw Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  if(!res.ok)throw Error('Chưa cập nhật được. Hãy kiểm tra giỏ hàng trước khi thử lại.')
  return res.json() as Promise<T>
 }
 async function count(){
  const key=token()
  return key?(await api<ServerLine[]>('/cart',key)).reduce((n,x)=>n+x.quantity,0)
    :readGuestCart(storage).reduce((n,x)=>n+x.qty,0)
 }
 async function add(item:Product|Combo, qty:number){
  const line=liveLine(item)
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Số lượng không hợp lệ.')
  const key=token()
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
 async function favorite(item:Product|Combo){
  const key=token()
  if(!key)return null
  const {productId}=liveLine(item)
  const rows=await api<{productId:string}[]>('/wishlist',key)
  const saved=rows.some(x=>x.productId===productId)
  await api('/wishlist/'+encodeURIComponent(productId),key,saved?'DELETE':'PUT')
  return !saved
 }
 return {count,add,favorite}
}
