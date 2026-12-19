import { lineIdentity, resolveSaleUnit, type SaleUnit } from '../../../../apps/api/src/sale-unit.ts'

type OldItem = {productId:string; quantity:number; productNameAtSale?:string|null; unitId?:string|null;unitName?:string|null;unitMultiplier?:number|null;sourceComboId?:string|null;unitPrice?:number|null}
type OldCombo = {comboId:string;quantity:number;name:string;unitPrice:number}
export type RebuyOrder = {items?:OldItem[];combos?:OldCombo[]}
export type RebuyProduct = {id:string;name:string;price:number;unit?:string;units?:SaleUnit[];active?:boolean;inventory?:{quantity:number;availableQuantity?:number};comboItems?:{productId:string;qty:number}[]}
export type RebuyCartLine = {productId:string;unitId?:string|null;quantity:number;unitMultiplier?:number}
type Component = {productId:string;unitId:string;quantity:number;multiplier:number;name:string;unit:string}
export type RebuyLine = {
 key:string;productId:string;unitId:string;name:string;unit:string;quantity:number;price:number|null;oldPrice:number|null
 reason:string;combo:boolean;comparison:string;components:Component[];before:number
}
const positive=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>0
const moneyValue=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0
const stock=(p:RebuyProduct)=>Math.max(0,p.inventory?.availableQuantity??p.inventory?.quantity??0)
function oldUnit(i:OldItem,p:RebuyProduct){
 const units=p.units??[]
 const match=(u:SaleUnit)=>i.unitMultiplier==null||u.multiplier===i.unitMultiplier
 if(i.unitId)return units.find(u=>u.id===i.unitId&&match(u))??null
 if(i.unitName){
  const found=units.filter(u=>u.name===i.unitName&&match(u))
  if(found.length===1)return found[0]!
  if(units.length||i.unitName!==p.unit)return null
 }
 if((i.unitMultiplier??1)===1){
  if(units.length===1&&units[0]!.multiplier===1)return units[0]!
  if(!units.length&&i.unitName&&i.unitName===p.unit)return resolveSaleUnit(p)
 }
 return null
}
function componentSignature(parts: {productId:string;unitId?:string|null;quantity:number;multiplier:number}[]){
 const counts=new Map<string,number>()
 for(const p of parts){
  const k=JSON.stringify([p.productId,p.unitId??'',p.multiplier])
  counts.set(k,(counts.get(k)??0)+p.quantity)
 }
 return JSON.stringify([...counts].sort(([a],[b])=>a.localeCompare(b)))
}
export function planRebuy(order:RebuyOrder, products:RebuyProduct[], cart:RebuyCartLine[], selected?:ReadonlySet<string>){
 const items=order.items??[], combos=order.combos??[]
 const lookup=new Map(products.filter(p=>p.active!==false).map(p=>[p.id,p]))
 const lines=new Map<string,RebuyLine>()
 const references=new Set(items.map(i=>i.sourceComboId).filter(Boolean))
 const ambiguous=combos.some(c=>!references.has(c.comboId))
 function base(productId:string,unitId:string,name:string,unit:string,quantity:number,price:number|null,oldPrice:number|null,combo:boolean,key=lineIdentity(productId,unitId)):RebuyLine{
  return {key,productId,unitId,name,unit,quantity,price,oldPrice,reason:'',combo,comparison:'',components:[],before:cart.find(r=>lineIdentity(r.productId,r.unitId)===lineIdentity(productId,unitId))?.quantity??0}
 }
 function parts(p:RebuyProduct):Component[]{
  return (p.comboItems??[]).flatMap(i=>{
   const child=lookup.get(i.productId), unit=child?resolveSaleUnit(child):null
   return child&&unit&&positive(unit.multiplier)&&positive(i.qty)?[{productId:child.id,unitId:unit.id,quantity:i.qty,multiplier:unit.multiplier,name:child.name,unit:unit.name}]:[]
  })
 }
 for(const c of combos){
  if(!positive(c.quantity))continue
  const id='combo:'+c.comboId, p=lookup.get(id)
  const row=base(id,'',p?.name??c.name,'combo',c.quantity,p&&moneyValue(p.price)?p.price:null,c.unitPrice,true)
  row.components=p?parts(p):[]
  if(!p||row.price===null||row.components.length<2||row.components.length!==p.comboItems?.length)row.reason='Combo hiện không bán.'
  else if(row.before+c.quantity>Math.min(99,stock(p)))row.reason='Không đủ số lượng combo sau khi tính giỏ hiện tại.'
  const history=items.filter(i=>i.sourceComboId===c.comboId)
  if(!history.length||history.some(i=>!positive(i.unitMultiplier)))row.comparison='Không đủ dữ liệu để đối chiếu combo cũ.'
  else {
   const current=row.components.map(i=>({...i,quantity:i.quantity*c.quantity}))
   row.comparison=componentSignature(current)===componentSignature(history.map(i=>({...i,multiplier:i.unitMultiplier!})))
    ?'Thành phần và quy cách khớp đơn cũ.':'Thành phần hoặc quy cách đã thay đổi.'
  }
  lines.set(row.key,row)
 }
 for(const i of items){
  if(i.sourceComboId||!positive(i.quantity))continue
  const p=lookup.get(i.productId), u=p?oldUnit(i,p):null
  const resolved=p&&u&&!p.comboItems&&moneyValue(u.price)&&positive(u.multiplier)
  const key=resolved?lineIdentity(i.productId,u.id):JSON.stringify(['old',i.productId,i.unitId??'',i.unitName??'',i.unitMultiplier??null])
  let row=lines.get(key)
  if(row){
   row.quantity+=i.quantity
   if(row.oldPrice!==i.unitPrice)row.oldPrice=null
  }else{
   row=base(i.productId,u?.id??'',i.productNameAtSale??p?.name??'Sản phẩm cũ',resolved?u.name:i.unitName??'',i.quantity,resolved?u.price:null,i.unitPrice??null,false,key)
   if(resolved)row.components=[{productId:i.productId,unitId:u.id,quantity:1,multiplier:u.multiplier,name:p.name,unit:u.name}]
   lines.set(key,row)
  }
  if(ambiguous)row.reason='Đơn cũ không xác định được đây là món lẻ hay thành phần combo.'
  else if(!p)row.reason='Sản phẩm hiện không bán.'
  else if(!resolved)row.reason='Không còn đúng quy cách của đơn cũ.'
  else if(row.quantity+row.before>Math.min(99,Math.floor(stock(p)/u.multiplier)))row.reason='Không đủ số lượng cho đúng quy cách.'
 }
 const chosen=[...lines.values()].filter(r=>!r.reason&&(selected?selected.has(r.key):!r.combo))
 const used=new Map<string,number>()
 const take=(part:Component,n:number)=>used.set(part.productId,(used.get(part.productId)??0)+part.quantity*part.multiplier*n)
 for(const r of cart){
  const p=lookup.get(r.productId)
  if(!p)continue
  if(p.comboItems){for(const part of parts(p))take(part,r.quantity);continue}
  const unit=resolveSaleUnit(p,r.unitId??'')
  if(unit)take({productId:p.id,unitId:unit.id,quantity:1,multiplier:unit.multiplier,name:p.name,unit:unit.name},r.quantity)
 }
 const involved=new Set<string>()
 for(const row of chosen)for(const part of row.components){involved.add(part.productId);take(part,row.quantity)}
 const conflicts=[...involved].filter(id=>(used.get(id)??0)>stock(lookup.get(id)!)).map(id=>lookup.get(id)!.name)
 const subtotal=chosen.reduce((n,r)=>n+r.quantity*(r.price??0),0)
 const signature=JSON.stringify({lines:[...lines.values()].map(r=>[r.key,r.name,r.unit,r.reason,r.price,r.oldPrice,r.quantity,r.comparison,r.before,r.components]),chosen:chosen.map(r=>r.key),conflicts})
 return {lines:[...lines.values()],chosen,conflicts,subtotal,signature}
}
