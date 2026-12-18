// V43 presentation stays in its own drawer and form components. The server owns prices, stock and status.
import { h, ref, shallowRef } from 'vue'
import { watchOrderUpdates } from '../services/orderUpdates'
import { normalizeOrderStatus, orderProgress } from '../../../../apps/storefront/src/utils/customerOrders.ts'
import { catalog, commerceRowItemId, itemFor, liveCombos } from '../domain/catalog'
import { acceptsGroupSnapshot,canCheckoutGroup,canEditGroup,groupBrowseLabel,groupDeliveryPhone,groupClock,groupIsOpen,isGroupFinished,readGroupShopping,writeGroupShopping,parseGroupInvite } from '../domain/groupCommerce'
import { money } from '../domain/format'
import { phoneField, voucherField } from '../forms/validation'
import CheckoutForm from '../forms/CheckoutForm.vue'
import PurchaseSummary from '../components/PurchaseSummary.vue'
import ItemPhoto from '../components/ItemPhoto.vue'
import QuantityControl from '../components/common/QuantityControl.vue'
import { action, smallAction, iconAction, emptyState, message, pair, stack, validated, submitAction } from './drawerViews'
import { showroomName } from '../domain/showroomName'

const esc=encodeURIComponent
const roomLabels={OPEN:'Đang chọn món',LOCKED:'Đã chốt nhóm',EXPIRED:'Đã hết hạn',ORDERED:'Đã đặt đơn',CANCELLED:'Đã hủy nhóm'}
const stateLabel=value=>roomLabels[value]??normalizeOrderStatus(value??'').label
const ongoingOrder=status=>['pending','confirmed','shipping'].includes(normalizeOrderStatus(status??'').key)

const idOf=(productId,unitId='')=>unitId?productId+':'+unitId:productId
const selection=rows=>rows.map(row=>idOf(row.productId,row.unitId))
const sum=rows=>rows.reduce((n,row)=>n+row.quantity*price(row),0)
const price=row=>row.unitPrice??row.product?.price??0
const label=row=>row.product?.name??findItem(row.productId,row.unitId)?.name??row.productId
const candidates=()=>[...Object.entries(catalog),...liveCombos.map(x=>[x.key,x])]
const findEntry=(id,unit='')=>candidates().find(([,p])=>p.sourceId===id&&(p.unitKey??'')===unit)??candidates().find(([,p])=>p.sourceId===id&&!p.baseId)
const findItem=(id,unit)=>findEntry(id,unit)?.[1]
// A short cart gets a few add-ons (deals first, then new items) instead of empty space.
const suggestions=rows=>{
 if(rows.length>2)return null
 const inCart=new Set(rows.map(row=>row.productId))
 const pick=Object.entries(catalog).filter(([,p])=>p.sourceId&&!p.baseId&&!p.parts&&p.available!==0&&!inCart.has(p.sourceId))
  .map(([key,p],order)=>({key,p,rank:(p.originalPrice>p.price?2:0)+(p.isNew?1:0),order}))
  .sort((a,b)=>b.rank-a.rank||a.order-b.order).slice(0,4)
 if(!pick.length)return null
 return h('section',{class:'cart-suggest','aria-labelledby':'cart-suggest-title'},[
  h('h3',{id:'cart-suggest-title'},'Hay mua kèm'),
  h('ul',{class:'cart-suggest-list'},pick.map(({key,p})=>h('li',{class:'cart-suggest-item'},[
   h(ItemPhoto,{item:key}),
   h('span',{class:'cart-suggest-name'},showroomName(p)),
   h('span',{class:'cart-suggest-price'},money(p.price)),
   iconAction('quick-add','Thêm '+p.name+' vào giỏ','add-cart',{'data-id':key}),
  ]))),
 ])
}
const nameField={name:'name',label:'Họ và tên',required:true,maxLength:200,autocomplete:'name'}
const addressFields=[{...nameField,name:'recipient',label:'Người nhận'},phoneField,{name:'address',label:'Địa chỉ chi tiết',required:true,maxLength:500}]
const groupPath=id=>'/group-orders/'+esc(id)

export function createNativeCommerce({api,panel,go,notify,close,copy,refreshCount,isOpen,drawer,makeId,showGroupRoomPage,showGroupCheckoutPage,leaveGroupCheckoutPage,isGroupReviewEntry,groupCheckoutHost,onGroupShortcut,onGroupMode=()=>{}}){
 let afterLogin=null, view=0, active='', rows=[], offers=[], saved=[], code='', quote=null,draft={},pending=null
 let quoteRequest=0,personalReviewNotice=''
 let group=null, events=null, busy=false, checkoutScope='', groupFresh=false, connected=false
 let shopping=readGroupShopping(localStorage), shoppingEpoch=0, shoppingFresh=false, shoppingChecking=false
 const shoppingSnapshot=shallowRef(null)
 let shortcutExpiry, shortcutSession=''
 function publishShortcut(group=null){
  clearTimeout(shortcutExpiry)
  const label=group&&api.token()?groupBrowseLabel(group):''
  shortcutSession=label?api.token():''
  onGroupShortcut(label?{code:group.inviteCode,label}:null)
  if(label&&group.status==='OPEN'){
   shortcutExpiry=setTimeout(()=>{
    publishShortcut();publishMode()
    if(active!=='group'&&active!=='group-checkout')void restoreShopping()
   },Math.max(0,Date.parse(group.expiresAt)-Date.now())+20)
  }
 }
 const groupKeys=new Map(),sendingGroup=shallowRef(false),checkoutAvailable=shallowRef(false)
 let inviteOpen=false,rosterOpen=false,pickerOpen=false,readyConfirm=false,exitConfirm=false,removeTarget='',groupError='',orderWatch=null,shoppingWatch=null
 let restoreNumber=0, reviewRoom=false
 const pendingInviteKey='dop-v43-pending-invite'
 const pendingCheckoutKey='dop-v43-pending-checkout'
 const pendingInvite=()=>{try{return parseGroupInvite(sessionStorage.getItem(pendingInviteKey)??'')}catch{return null}}
 const authNotice=()=>pendingInvite()?(pendingCheckout()?'Đăng nhập để tiếp tục kiểm tra đơn nhóm.':'Đăng nhập để xem lời mời và tham gia nhóm.'):''
 function savePendingInvite(code,checkoutStep){
  try{
   if(code)sessionStorage.setItem(pendingInviteKey,code);else sessionStorage.removeItem(pendingInviteKey)
   if(code&&checkoutStep)sessionStorage.setItem(pendingCheckoutKey,checkoutStep);else sessionStorage.removeItem(pendingCheckoutKey)
  }catch{}
 }
 function pendingCheckout(){
  try{const step=sessionStorage.getItem(pendingCheckoutKey);return step==='receiving'||step==='payment'?step:undefined}catch{return undefined}
 }
 const errorText=e=>e instanceof Error?e.message:'Chưa kết nối được API.'
 const render=(title,body,foot=null,back='menu',options={})=>panel(title,body,foot,back,false,false,{headerAction:/^group(?:-|$)/.test(active)?'group':'',signature:['group','group-start','vouchers','account'].includes(active),...options,nativePanel:true})
 const fail=e=>notify(errorText(e))
 function sequence(name,draw){
  stopGroupEvents();stopOrderWatch()
  active=name
  syncShoppingWatch()
  const epoch=++view
  return draw(()=>epoch===view)
 }
 function requireUser(next){
  if(api.token())return next()
  afterLogin=next
  return go('login')
 }
 async function authenticate(mode,values){
  const {email,password,name}=values
  await api.authenticate(mode,{email,password,name})
  await restoreShopping()
  await refreshCount()
  const invite=pendingInvite(),checkoutStep=pendingCheckout()
  const next=afterLogin??(invite?()=>openGroup(invite,{checkoutStep}):null);afterLogin=null;savePendingInvite(null)
  if(next){await go('home');await next()}
  else{await go('home');await account()}
 }
 async function logout(){
  try{await api.logout()}catch(e){if(e.status!==401)return fail(e);localStorage.removeItem('dop_customer_access_token')}
  invalidate();rows=[];draft={};pending=null;code='';quote=null;group=null;checkoutScope='';readyConfirm=false;inviteOpen=false;saved=[];afterLogin=null;groupKeys.clear();saveShopping(null)
  shoppingSnapshot.value=null;publishShortcut();savePendingInvite(null)
  await refreshCount();close();notify('Đã đăng xuất')
 }
 function invalidate(){++view;active='';readyConfirm=false;exitConfirm=false;removeTarget='';stopGroupEvents();stopOrderWatch();syncShoppingWatch()}
 function button(label,fn,variant='light',attrs={}){return action(undefined,label,variant,{onClick:fn,...attrs})}
 function notice(e,retry){return stack([message(errorText(e),'attention'),retry?button('Thử lại',retry):null])}
 const rowLines=(lines,edit,groupRows=false,css='cart-lines',showCurrentPrice=true)=>h('div',{class:css},lines.map(r=>{
  const photo=commerceRowItemId(r)
  const thumbnail=photo===undefined?null:itemFor(photo)
  const item=idOf(r.productId,r.unitId),name=label(r)
  const unit=r.unitName??r.product?.unit??thumbnail?.unit??''
  const controlName=groupRows&&unit?name+' · '+unit:name
  const cap=Math.min(99,Number(r.availableUnitStock??findItem(r.productId,r.unitId)?.available??99))
  return h('div',{class:'row cart-line',key:item},[
   photo!==undefined?h(ItemPhoto,{item:photo}):h('span',{class:'photo','aria-hidden':true}),
   h('div',{class:'line-text'},[h('b',name),h('small',unit+' · '+r.quantity+' phần'),
    edit?h('div',{class:'qty'},[h(QuantityControl,{name:controlName,quantity:r.quantity,limit:cap,onStep:step=>edit(r,Math.max(1,Math.min(cap,r.quantity+step)))})]):null]),
   h('div',{class:'row-buttons'},[showCurrentPrice?h('strong',money(r.quantity*price(r))):null,edit?iconAction(undefined,'Xóa '+controlName,'trash',{onClick:()=>edit(r,0)}):null]),
  ])
 }))
 async function change(r,quantity){
  if(busy||quantity===r.quantity)return
  busy=true
  try{await api.setQuantity(r,quantity);await refreshCount();await cart()}catch(e){fail(e)}finally{busy=false}
 }
 function syncOfferData(){
  return Promise.all([api.promotions(),api.token()?api.account('/saved-vouchers').catch(()=>null):[]]).then(([all,mine])=>{offers=all;saved=mine??[]})
 }
 function voucherUI(embedded=false){
  const catalog=offers.map(o=>{
   const isSaved=saved.some(x=>x.promotionCode===o.code)
   const discount=o.kind==='percent'?o.value+'%':o.kind==='shipping'?'Phí giao hàng':money(o.value)
   return h('div',{class:'row'},[h('div',{class:'line-text'},[h('b',o.code),h('small',discount+(o.minimum?' · Từ '+money(o.minimum):''))]),
    h('div',{class:'row-buttons'},[
     embedded?button('Áp dụng '+o.code,()=>apply(o.code)):button(isSaved?'Bỏ lưu '+o.code:'Lưu mã '+o.code,()=>requireUser(async()=>{
      try{await api.account('/saved-vouchers/'+esc(o.code),isSaved?'DELETE':'PUT');await vouchers()}catch(e){fail(e)}
     })),
     !embedded?button('Dùng mã '+o.code,()=>{code=o.code;cart()}):null,
    ])])
  })
  return h('div',{class:'stack'},[
   embedded?validated('live-voucher',[{...voucherField([]),rules:[]}],data=>apply(data.code),{compact:true,initialValues:{code}},[submitAction('live-voucher','Áp dụng')]):null,
   code&&embedded?button('Gỡ mã '+code,()=>apply('')):null,
   ...catalog,
  ])
 }
 function saveShopping(next){
  if(shopping?.code!==next?.code||shopping?.mode!==next?.mode)shoppingEpoch++
  shopping=next
  if(!next)shoppingFresh=false
  writeGroupShopping(localStorage,next);syncShoppingWatch();publishMode()
 }
 // Storefront parity: in group mode the normal add buttons fill the group basket.
 function publishMode(){
  const g=shoppingSnapshot.value
  const known=shoppingFresh&&g?.inviteCode===shopping?.code
  // blocked: verified that this member can no longer add (ready/locked). Unverified stays clickable so the tap can explain.
  onGroupMode(shoppingForGroup()?{code:shopping.code,ready:known&&canEditGroup(g),blocked:known&&!canEditGroup(g)}:null)
 }
 function setShoppingMode(mode){
  const g=shoppingSnapshot.value
  if(mode==='group'){
   if(!shoppingFresh||!g||!canEditGroup(g))return false
   saveShopping({code:g.inviteCode,mode:'group'});return true
  }
  if(shopping&&shopping.mode!=='personal')saveShopping({code:shopping.code,mode:'personal'})
  return true
 }
 // The selected destination survives verification failures. A missing room
 // snapshot must never turn an explicit group purchase into a personal one.
 function shoppingForGroup(){return !!api.token()&&shopping?.mode==='group'}
 async function addToGroupBasket(product,n=1){
  const session=api.token(), target=shoppingForGroup()?shopping.code:'', epoch=shoppingEpoch
  const current=()=>shoppingEpoch===epoch&&api.token()===session&&shoppingForGroup()&&shopping.code===target
  if(!target)return {ok:false,message:'Chưa chọn nhóm để mua.'}
  if(!shoppingFresh||shoppingSnapshot.value?.inviteCode!==target){
   if(!shoppingChecking)void restoreShopping()
   return {ok:false,message:'Chưa xác nhận được giỏ nhóm. Hãy thử lại sau.'}
  }
  let g
  try{g=await api.account('/group-orders/invite/'+esc(target))}
  catch{
   if(current()){shoppingFresh=false;publishMode()}
   return {ok:false,message:'Không tải được nhóm. Hãy thử lại.'}
  }
  if(!current()||g.inviteCode!==target)return {ok:false,message:'Giỏ đang chọn đã thay đổi. Hãy thử lại.'}
  rememberShopping(g)
  if(!current()||!canEditGroup(g))return {ok:false,message:'Nhóm đã chốt hoặc hết giờ. Không thể thêm món.'}
  const me=g.members?.find(m=>m.isMe)
  const id=product.sourceId,fallback=product.defaultSale?.id??''
  const requested=product.unitKey??fallback
  const line=me?.items.find(x=>x.productId===id&&(x.unitId??'')===requested)??(requested===fallback?me?.items.find(x=>x.productId===id&&!x.unitId):undefined)
  const previous=line?.quantity??0,quantity=previous+n
  if(quantity>99)return {ok:false,message:'Tối đa 99 phần mỗi món'}
  try{await api.account(groupPath(g.id)+'/items/'+esc(id),'PUT',{quantity,unitId:line?.unitId??requested,expectedQuantity:previous})}
  catch{await restoreShopping();return {ok:false,message:'Không thêm được vào giỏ nhóm. Có thể tồn kho không đủ hoặc nhóm đã chốt.'}}
  await restoreShopping()
  return {ok:true}
 }
 function shopForGroup(g){
  rememberShopping(g,{select:true})
  if(!setShoppingMode('group'))return
  void go('shelf',0)
 }
 const groupSteps=step=>h('ol',{class:'purchase-steps group-steps','aria-label':'Các bước đặt nhóm'},['Giỏ nhóm','Nhận hàng','Thanh toán'].map((text,i)=>h('li',{'aria-current':step===i+1?'step':undefined,class:{'step-done':step>i+1}},[h('span',{class:'step-number','aria-hidden':'true'},i+1),h('span',text)])))
 const totals=(q,promoCode=q?.promotionCode)=>q?[
  pair('Tạm tính',money(q.subtotal)),
  pair('Phí giao hàng',q.shippingFee?money(q.shippingFee):'Miễn phí'),
  q.merchandiseDiscount?pair(promoCode?'Ưu đãi sản phẩm · '+promoCode:'Ưu đãi sản phẩm','−'+money(q.merchandiseDiscount)):null,
  q.shippingDiscount?pair('Ưu đãi vận chuyển','−'+money(q.shippingDiscount)):null,
 ]:[]
 const subtotalRow=()=>pair('Tổng cộng',money(quote?.total??sum(rows)),'price-row grand')
 async function apply(next){
  const value=next.trim().toUpperCase()
  if(!api.token())return requireUser(()=>apply(value))
  if(busy||pending)return
  const origin=view, request=++quoteRequest
  busy=true
  try{
   const fresh=await api.account('/quote','POST',{productIds:selection(rows),code:value||undefined})
   if(origin!==view||request!==quoteRequest)return
   code=value;quote=fresh
  }catch(e){if(origin===view&&request===quoteRequest)fail(e);return}
  finally{busy=false}
  if(origin===view&&request===quoteRequest){
   if(active==='cart')drawCart()
   else if(active==='payment'||active==='checkout')showPayment()
  }
 }
 const ActiveGroupEntry=()=>{
  const room=shoppingSnapshot.value
  return room?.isMember&&!isGroupFinished(room)?h('section',{class:'stack cart-group-entry','aria-label':'Nhóm đang hoạt động'},[
   h('h3','Nhóm đang hoạt động'),sharedGroupRow(room),
  ]):null
 }
 // Storefront parity (CartGroupEntry): create a group, join by code, or open "Nhóm của tôi" from the cart.
 function createGroupNow(minutes){
  return requireUser(async()=>{
   if(busy)return
   busy=true
   try{
    const created=await api.account('/group-orders','POST',{name:'Đơn nhóm DOP Mart',durationMinutes:minutes})
    saveShopping({code:created.inviteCode,mode:'personal'});shoppingSnapshot.value=null
    touchGroup(created)
    await openGroup(created.inviteCode)
   }catch(e){fail(e)}finally{busy=false}
  })
 }
 const CartGroupEntry={setup(){
  const duration=ref('30'),joinOpen=ref(false),invite=ref(''),error=ref('')
  const join=event=>{
   event.preventDefault()
   const invitation=parseGroupInvite(invite.value)
   if(invitation)void openGroup(invitation)
   else{error.value='Mã hoặc link chưa hợp lệ.';document.getElementById('cart-group-code')?.focus()}
  }
  return()=>h('section',{id:'cart-group-order',class:'cart-group-entry','aria-labelledby':'cart-group-heading'},[
   h('div',{class:'cart-group-intro'},[h('h3',{id:'cart-group-heading'},'Gom đơn cùng đồng nghiệp'),h('p','Mỗi người chọn món. Trưởng nhóm đặt chung.')]),
   h('div',{class:'cart-group-controls'},[
    h('label',{class:'sr',for:'cart-group-duration'},'Thời gian mở nhóm'),
    h('select',{id:'cart-group-duration',value:duration.value,onChange:e=>{duration.value=e.target.value}},[15,30,60].map(v=>h('option',{value:String(v)},v+' phút'))),
    h('button',{type:'button',class:'btn light cart-group-cta',onClick:()=>createGroupNow(Number(duration.value))},'Tạo nhóm'),
   ]),
   h('div',{class:'cart-group-links'},[
    h('button',{type:'button',class:'cart-group-link','aria-expanded':joinOpen.value?'true':'false','aria-controls':'cart-group-invite',
     onClick:()=>{joinOpen.value=!joinOpen.value;error.value=''}},joinOpen.value?'Đóng nhập mã':'Nhập mã mời'),
    h('button',{type:'button',class:'cart-group-link',onClick:()=>beginGroup()},'Nhóm của tôi'),
   ]),
   joinOpen.value?h('form',{id:'cart-group-invite',class:'stack cart-group-invite',onSubmit:join},[
    h('label',{for:'cart-group-code'},'Mã mời hoặc link nhóm'),
    h('input',{id:'cart-group-code',value:invite.value,autocomplete:'off',placeholder:'Nhập mã hoặc dán link',
     'aria-invalid':error.value?'true':undefined,'aria-describedby':error.value?'cart-group-invite-error':undefined,
     onInput:e=>{invite.value=e.target.value;error.value=''}}),
    error.value?h('p',{id:'cart-group-invite-error',role:'alert'},error.value):null,
    h('button',{type:'submit',class:'btn light'},'Vào nhóm'),
   ]):null,
  ])
 }}
 function drawCart(){
  const foot=rows.length?[subtotalRow(),action('checkout','Tiếp tục')]:null
  const g=shoppingSnapshot.value
  const title=g&&!isGroupFinished(g)?'Giỏ cá nhân':'Giỏ hàng'
  render(title,rows.length?h('div',{class:'cart-layout'},[
   h('div',{class:'cart-main'},[h(CartGroupEntry),h(ActiveGroupEntry),rowLines(rows,change),smallAction('more','Chọn thêm món','add-more',{},'plus'),suggestions(rows)]),
   h('div',{class:'cart-side'},[h('details',{class:'cart-voucher',open:code?true:undefined},[h('summary',['Mã giảm giá',code?h('small',code):null]),voucherUI(true)]),
    h('div',{class:'cart-utilities'},[smallAction('orders','Đơn của tôi','case-entry',{},'orders')])]),
  ]):stack([h(CartGroupEntry),h(ActiveGroupEntry),emptyState('cart','Giỏ hàng còn trống','Chọn món cho giờ nghỉ tiếp theo nhé.',[action('browse','Xem sản phẩm')])]),foot,'',{layer:'cart'})
 }
 async function cart(){
  setShoppingMode('personal')
  if(checkoutScope&&checkoutScope!=='personal'&&!pending){checkoutScope='personal';code='';quote=null;draft={}}
  return sequence('cart',async current=>{
   try{
    await Promise.all([restoreShopping(),syncOfferData().catch(()=>{}),api.cartRows().then(a=>{if(current())rows=a})])
    if(!current())return
    quote=null
    if(rows.length&&api.token())try{quote=await api.account('/quote','POST',{productIds:selection(rows),code:code||undefined})}catch(e){if(code){code='';fail(e)}}
    if(current())drawCart()
   }catch(e){if(current())render('Giỏ hàng',notice(e,cart),null,'',{layer:'cart'})}
  })
 }
 const purchaseRows=groupId=>groupId?group?.items??[]:rows
 const summary=groupId=>h(PurchaseSummary,{count:purchaseRows(groupId).reduce((n,r)=>n+r.quantity,0)},{default:()=>h('div',{class:'summary'},[
  h('h3','Món đã chọn'),...purchaseRows(groupId).map(r=>{
   const photo=commerceRowItemId(r)
   const thumbnail=photo===undefined?null:itemFor(photo)
   const unit=r.unitName??r.product?.unit??thumbnail?.unit
   return h('div',{class:'summary-line purchase-summary-item'},[
    photo!==undefined?h(ItemPhoto,{item:photo}):null,
    h('span',{class:'line-text'},[r.quantity+' × '+label(r),unit?h('small',unit):null]),
    h('strong',money(r.quantity*price(r))),
   ])
  }),
  ...(!groupId&&quote?totals(quote,code):[]),
 ])})
 const groupFlow=children=>h('div',{class:'stack native-group-flow'},children)
 const groupToolbar=(progress,meta,room=false)=>h('div',{class:['group-toolbar',{'group-room-toolbar':room}]},[progress,meta])
 function groupReview(){
  const g=group
  return h('details',{class:'cart-voucher group-review',open:matchMedia('(min-width:901px)').matches},[
   h('summary','Giỏ hàng nhóm · '+(g.itemCount??0)+' món'),
   h('div',{class:'cart-lines'},g.members.map(m=>h('section',{key:m.id},[
    h('div',{class:'member-head'},[h('b',m.customer?.name||'Thành viên'),h('span',m.readyAt?'Đã chốt':'Đang chọn')]),
    m.items.length?rowLines(m.items):h('p','Chưa chọn món'),
   ]))),
  ])
 }
 const quoteFor=groupId=>api.account(groupId?groupPath(groupId)+'/quote':'/quote','POST',groupId?{code:code||undefined}:{productIds:selection(rows),code:code||undefined})
 const groupConnection=()=>h('p',{class:'group-page-sync',role:'status','data-group-connection':''},
  !groupFresh?'Đang kết nối lại':connected?'Đồng bộ trực tiếp':'Đồng bộ định kỳ')
 function groupDelivery(groupId,current,reviewNotice='',previousTotal){
  const room=group
  const checking=shallowRef(false),error=shallowRef('')
  const fields=[
   {...nameField,label:'Người nhận'},
   {...phoneField,label:'Số điện thoại',type:'tel',maxLength:30,rules:[value=>groupDeliveryPhone(value)?undefined:'Kiểm tra số điện thoại (8–16 ký tự).']},
   {name:'office',label:'Địa chỉ giao hàng',type:'textarea',required:true,maxLength:500,autocomplete:'street-address'},
  ]
  const valid=async values=>{
   if(!current()||busy)return
   checking.value=true;error.value='';busy=true
   draft=values
   code=String(groupCheckoutHost.querySelector('#v43-group-voucher')?.value??'').trim().toUpperCase()
   try{
    await verifyGroupCheckout(groupId)
    const fresh=await quoteFor(groupId)
    if(current()){quote=fresh;busy=false;showPayment(groupId,previousTotal)}
   }catch(e){if(current())error.value=errorText(e)}
   finally{checking.value=false;busy=false}
  }
  const Delivery=()=>h('section',{class:'stack native-group-task group-receiving','aria-label':'Thông tin nhận hàng','aria-busy':checking.value},[
   h('h3','Thông tin giao hàng'),
   h('p','Chỉ trưởng nhóm thấy thông tin nhận hàng.'),
   reviewNotice?h('p',{role:'status',class:'group-error'},reviewNotice):null,
   h('div',{onInput:e=>{
    const field=e.target?.name
    if(['name','phone','office'].includes(field))draft={...draft,[field]:e.target.value}
    if(e.target?.id==='v43-group-voucher')code=e.target.value
   }},[validated('v43-group-delivery',fields,valid,{initialValues:draft},[
    h('details',{class:'cart-voucher group-voucher',open:code?true:undefined},[
     h('summary','Mã ưu đãi'),h('div',{class:'field'},[
      h('label',{for:'v43-group-voucher'},'Mã ưu đãi'),
      h('input',{id:'v43-group-voucher',maxlength:50,placeholder:'Không bắt buộc',value:code,autocomplete:'off','aria-describedby':'v43-group-voucher-help'}),
      h('p',{id:'v43-group-voucher-help',class:'help'},'Mã được kiểm tra ở bước tiếp theo.'),
     ]),
    ]),
   ])]),
   error.value?h('p',{role:'alert',class:'group-error'},error.value):null,
  ])
  const ReviewAction=()=>action(undefined,checking.value?'Đang kiểm tra…':'Kiểm tra tổng tiền','main',{
   type:'submit',form:'v43-group-delivery',disabled:checking.value||!checkoutAvailable.value,
  })
  showGroupCheckoutPage({title:'Nhận hàng',code:room.inviteCode,step:'receiving',groupName:room.name,
   body:groupFlow([groupToolbar(groupSteps(2),groupConnection()),h('div',{class:'native-group-grid'},[h(Delivery),groupReview()])]),
   foot:[pair('Tổng đơn nhóm',money(room.total??0),'price-row grand'),h(ReviewAction)],
   back:()=>leaveGroupCheckoutPage(room.inviteCode)})
 }
 async function checkout(showRenewedPayment=false){
  if(pending?.groupId)return notify('Hãy kiểm tra kết quả lần đặt trước trong đúng giỏ hàng.')
  if(checkoutScope&&checkoutScope!=='personal'){code='';quote=null;draft={}}
  checkoutScope='personal'
  return requireUser(()=>sequence('checkout',async current=>{
   try{
    if(pending)return showPayment()
    rows=await api.cartRows();if(!current())return;if(!rows.length)return cart()
    const [profile,addresses]=await Promise.all([api.account('/profile'),api.account('/addresses'),syncOfferData().catch(()=>{})])
    try{quote=await quoteFor()}catch(e){if(!code)throw e;code='';quote=await quoteFor();fail(e)}
    if(!current())return
    if(showRenewedPayment===true)return showPayment()
    personalReviewNotice=''
    const address=addresses[0]
    draft={name:draft.name??address?.recipient??profile.name??'',phone:draft.phone??address?.phone??profile.phone??'',office:draft.office??address?.address??'',note:draft.note??''}
    render('Thông tin nhận hàng',h('div',{class:'checkout-layout'},[
     h('section',{class:'stack delivery-info','aria-label':'Thông tin nhận hàng'},[
      addresses.length>1?h('div',{class:'saved-places'},addresses.map(a=>button(a.address,()=>{
       draft={...draft,name:a.recipient,phone:a.phone,office:a.address};checkout()
      }))):null,
      h(CheckoutForm,{live:true,owner:'personal',team:false,places:[],draft,onInput:e=>{const field=e.target?.name;if(['name','phone','office','note'].includes(field))draft={...draft,[field]:e.target.value}},onValid:values=>{draft=values;showPayment()}}),
     ]),summary(),
    ]),[subtotalRow(),submitAction('checkout','Đến thanh toán')],'cart',{layer:'checkout'})
   }catch(e){if(current())render('Thông tin nhận hàng',notice(e,()=>checkout()),null,'cart',{layer:'checkout'})}
  }))
 }
 function showPayment(groupId,previousTotal){
  if(groupId&&group?.id!==groupId)return
  const editGroup=()=>{if(!sendingGroup.value)void openGroup(group.inviteCode,{checkoutStep:'receiving'})}
  if(!draft.name||!draft.phone||!draft.office)return groupId?editGroup():checkout()
  active=groupId?'group-checkout':'payment'
  const content=h('div',{class:groupId?'native-group-grid':'checkout-layout'},[
   h('section',{class:['stack delivery-info payment-method',groupId?'native-group-task':null]},[
    h('p',{class:'payment-choice'},h('strong','Thanh toán khi nhận hàng')),
    h('div',{class:'payment-delivery'},[h('h3','Thông tin nhận hàng'),h('p',draft.name),h('p',draft.phone),h('p',draft.office),draft.note?h('p',draft.note):null,
     !pending?button('Sửa thông tin nhận hàng',groupId?editGroup:checkout):null]),
    groupId&&quote?h('div',{class:'summary'},[
     previousTotal!=null?message(previousTotal===quote.total?'Đã kiểm tra lại giá và ưu đãi. Hãy xác nhận tổng tiền bên dưới.':'Tổng COD đã đổi: '+money(previousTotal)+' → '+money(quote.total)+'.','attention'):null,
     ...totals(quote,code),
    ]):null,
    !groupId&&personalReviewNotice?message(personalReviewNotice,'attention'):null,
    !pending?(groupId?null:voucherUI(true)):message('Chưa xác nhận được kết quả lần gửi trước. Kiểm tra đơn hoặc gửi lại đúng thông tin.','attention'),
   ]),groupId?groupReview():summary(),
  ])
  const ConfirmGroup=()=>button(sendingGroup.value?'Đang xác nhận…':pending?'Kiểm tra lại lần gửi':'Xác nhận đặt hàng (COD)',
   ()=>submit(groupId),'main',{disabled:sendingGroup.value||(!pending&&!checkoutAvailable.value)})
  if(groupId){
   return showGroupCheckoutPage({title:'Thanh toán',code:group.inviteCode,step:'payment',groupName:group.name,
    body:groupFlow([groupToolbar(groupSteps(3),groupConnection()),content]),
    foot:[pair('Tổng thanh toán',money(quote?.total??pending?.body.expectedTotal??0),'price-row grand'),h(ConfirmGroup)],
    back:editGroup,busy:sendingGroup})
  }
  render('Thanh toán',content,[subtotalRow(),button(pending?'Kiểm tra lại lần gửi':'Xác nhận đặt hàng',()=>submit(),'main',{disabled:busy||(!quote&&!pending)})],'checkout',{layer:'payment'})
 }
 async function verifyGroupCheckout(id){
  const origin=view
  const current=await api.account(groupPath(id))
  if(origin!==view||group?.id!==id)throw Error('Nhóm đã thay đổi.')
  if(!touchGroup(current,{track:false})||!canCheckoutGroup(group))throw Error('Chỉ trưởng nhóm được thanh toán khi giỏ đã chốt và không có lần gửi đang xử lý.')
 }
 async function submit(groupId){
  if(busy||pending&&pending.groupId!==groupId||checkoutScope!==(groupId??'personal'))return
  if(!pending&&!quote)return
  if(groupId&&(group?.id!==groupId||active!=='group-checkout'))return
  const origin=view
  busy=true
  if(groupId)sendingGroup.value=true
  if(groupId&&!groupKeys.has(groupId))groupKeys.set(groupId,makeId())
  const body=pending?.body??{key:groupId?groupKeys.get(groupId):makeId(),recipient:draft.name,phone:draft.phone,
   address:draft.office+(draft.note?' · Ghi chú: '+draft.note:''),payment:'cod',code:code||undefined,
   expectedTotal:quote.total,reviewToken:quote.reviewToken,
   ...(!groupId?{productIds:selection(rows)}:{})}
  const previous=pending
  pending={body,groupId}
  const room=groupId&&group?.id===groupId?group.inviteCode:null
  let sent=false
  try{
   if(groupId&&!previous)await verifyGroupCheckout(groupId)
   if(groupId&&origin!==view){pending=previous;return}
   sent=true
   const result=await api.account(groupId?groupPath(groupId)+'/checkout':'/checkout','POST',body)
   pending=null;draft={};code='';quote=null;personalReviewNotice=''
   await refreshCount().catch(()=>{})
   if(room){if(origin===view)await leaveGroupCheckoutPage(room);return}
   showOrder(result,true)
  }catch(e){
   if(room){
    if(!sent&&!previous){pending=null;quote=null;busy=false;if(origin===view){await openGroup(room,{checkoutStep:'receiving'});fail(e)}return}
    let latest
    try{latest=await api.account(groupPath(groupId))}catch{/* Outcome remains uncertain. */}
    if(latest?.status==='ORDERED'){pending=null;draft={};code='';quote=null;await refreshCount().catch(()=>{});if(origin===view)return leaveGroupCheckoutPage(room);return}
    if(latest?.status==='LOCKED'&&!latest.checkoutInProgress&&[400,401,404,409].includes(e.status)){
     const previousTotal=body.expectedTotal
     pending=null;quote=null;busy=false
     if(origin!==view)return
     return openGroup(room,{checkoutStep:'receiving',reviewNotice:'Đơn chưa được tạo. Kiểm tra lại giá, tồn kho và mã ưu đãi trước khi xác nhận.',previousTotal})
    }
   }else if(!previous&&[400,401,404,409].includes(e.status)){
    pending=null;quote=null;busy=false
    if(origin!==view)return
    personalReviewNotice='Đơn chưa được tạo. Kiểm tra lại giá và ưu đãi, rồi xác nhận lại.'
    if(e.status!==401)return checkout(true)
   }
   busy=false
   if(!groupId||origin===view){showPayment(groupId);fail(e)}
  }finally{if(groupId)sendingGroup.value=false;busy=false}
 }
 function stopOrderWatch(){orderWatch?.stop();orderWatch=null}
 function startOrderWatch(current,loader){
  stopOrderWatch()
  const session=api.token()
  const alive=()=>current()&&isOpen()&&!!session&&api.token()===session
  const watch=watchOrderUpdates({alive,stream:api.groupEvents,refresh:async()=>{
   const ids=await loader(alive)
   if(alive())watch.setGroups(ids)
  }})
  orderWatch=watch
  return watch
 }
 function orderTracking(status,live=false){
  const steps=['pending','confirmed','shipping','delivered']
  const stage=orderProgress(status)
  return stage<0?null:h('ol',{class:'progress','aria-label':'Tiến độ đơn','aria-live':live?'polite':undefined},steps.map((step,i)=>h('li',{class:i<=stage?'done':undefined,'aria-current':i===stage?'step':undefined},stateLabel(step))))
 }
 function orderBody(o){
  const itemNames=(o.items??[]).filter(i=>!i.sourceComboId).map(i=>pair(i.quantity+' × '+(i.productNameAtSale||findItem(i.productId)?.name||i.productId)+(i.unitName?' · '+i.unitName:''),money((i.unitPrice??0)*i.quantity)))
  const comboNames=(o.combos??[]).map(i=>pair(i.quantity+' × '+i.name,money(i.unitPrice*i.quantity)))
  return stack([
   h('h3',{'aria-live':'polite'},stateLabel(o.status)),h('p',o.groupOrder?.name??'Cá nhân'),
   orderTracking(o.status),
   h('div',{class:'summary'},[...comboNames,...itemNames,...(o.subtotal==null?[]:totals(o)),o.discount&&!o.merchandiseDiscount&&!o.shippingDiscount?pair('Ưu đãi','−'+money(o.discount)):null,pair(o.status==='cancelled'?'Giá trị đơn trước khi hủy':'Tổng cộng',money(o.total),'price-row grand')]),
   o.address?h('p',[o.recipient,o.address].filter(Boolean).join(' · ')):null,
   h('p',{class:'help'},o.status==='cancelled'?'Không cần thanh toán.':'Thanh toán khi nhận hàng'),
  ])
 }
 function showOrder(o,created=false){
  return sequence('order',current=>{
   const order=shallowRef(o)
   const Body=()=>orderBody(order.value)
   render(created?'Đã tạo đơn hàng':o.id,h(Body),action('orders','Đơn của tôi'),'orders',{layer:'order',orderId:o.id})
   startOrderWatch(current,async alive=>{
    const orders=await api.account('/orders')
    const next=orders.find(x=>x.id===o.id)
    if(alive()&&next)order.value=next
    return ongoingOrder(next?.status)?[next.groupOrder?.id].filter(Boolean):[]
   }).setGroups(ongoingOrder(o.status)?[o.groupOrder?.id].filter(Boolean):[])
  })
 }
 function sharedGroupRow(g){
  return h('button',{class:'history-row',type:'button',onClick:()=>openGroup(g.inviteCode),key:g.id},[
   h('span',[h('b',g.name),h('small','Đơn nhóm')]),
   h('span',{'aria-live':'polite'},stateLabel(g.order?.status??g.status)),
  ])
 }
 async function refreshSharedGroup(previous,alive){
  if(!previous?.id)return null
  try{
   const next=await api.account(groupPath(previous.id))
   if(!alive()||!next.isMember)return previous
   rememberShopping(next)
   return acceptsGroupSnapshot(previous,next,previous.inviteCode)?next:previous
  }catch{return previous}
 }
 async function orders(orderId){
  return requireUser(()=>sequence('orders',async current=>{
   try{
    const [list]=await Promise.all([api.account('/orders'),restoreShopping()])
    if(!current())return
    if(typeof orderId==='string'&&orderId){const selected=list.find(x=>x.id===orderId);if(selected)return showOrder(selected)}
    const items=shallowRef(list)
    // A member may see the active shared shipment in this view, not the host's private order record.
    // Keep its terminal update until leaving this view; on reopen only the host has order history.
    const shared=shallowRef(shoppingSnapshot.value?.isMember&&!shoppingSnapshot.value.isOwner&&!isGroupFinished(shoppingSnapshot.value)?shoppingSnapshot.value:null)
    const watched=()=>[...new Set([
     shared.value&&!isGroupFinished(shared.value)?shared.value.id:null,
     ...items.value.filter(o=>ongoingOrder(o.status)).map(o=>o.groupOrder?.id),
    ].filter(Boolean))]
    const Body=()=>items.value.length||shared.value?stack([
     shared.value?sharedGroupRow(shared.value):null,
     ...items.value.map(o=>h('button',{type:'button',class:'history-row',key:o.id,onClick:()=>showOrder(o)},[
      h('span',[h('b',o.id),h('small',new Date(o.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})),h('small',o.groupOrder?.name??'Cá nhân')]),
      h('span',[h('b',money(o.total)),h('small',{'aria-live':'polite'},stateLabel(o.status))]),
     ])),
    ]):emptyState('orders','Chưa có đơn nào','Đơn của bạn sẽ xuất hiện ở đây sau khi xác nhận.')
    render('Đơn của tôi',h(Body),action('browse','Xem sản phẩm'),'menu',{layer:'orders'})
    startOrderWatch(current,async alive=>{
     const [next,nextShared]=await Promise.all([api.account('/orders'),refreshSharedGroup(shared.value,alive)])
     if(alive()){items.value=next;shared.value=nextShared}
     return watched()
    }).setGroups(watched())
   }catch(e){if(current())render('Đơn của tôi',notice(e,()=>orders(orderId)))}
  }))
 }
 async function vouchers(){return sequence('vouchers',async current=>{
  try{await syncOfferData();if(current())render('Voucher',offers.length?voucherUI(false):emptyState('bag','Chưa có ưu đãi','Quay lại sau để xem mã mới.'))}
  catch(e){if(current())render('Voucher',notice(e,vouchers))}
 })}
 async function account(tab='overview'){
  return requireUser(()=>sequence('account',async current=>{
   try{
    const profile=await api.account('/profile')
    if(!current())return
    if(tab==='profile')return render('Thông tin cá nhân',stack([
     h('p',profile.email),validated('live-profile',[nameField,{...phoneField,required:false}],async values=>{
      try{await api.account('/profile','PATCH',{name:values.name,phone:values.phone||null});await account('profile');notify('Đã lưu thông tin cá nhân.')}catch(e){fail(e)}
     },{initialValues:profile},[submitAction('live-profile','Lưu thay đổi')]),
    ]),null,'account')
    if(tab==='addresses'){
     const addresses=await api.account('/addresses');if(!current())return
     const edit=a=>render(a?'Sửa địa chỉ':'Thêm địa chỉ',validated('live-address',addressFields,async values=>{
      try{await api.account('/addresses'+(a?'/'+esc(a.id):''),a?'PATCH':'POST',values);await account('addresses');notify('Đã lưu địa chỉ.')}catch(e){fail(e)}
     },{initialValues:a},[submitAction('live-address','Lưu địa chỉ')]),null,'addresses')
     return render('Sổ địa chỉ',stack(addresses.map(a=>h('div',{class:'row'},[
      h('div',{class:'line-text'},[h('b',a.recipient),h('small',a.phone),h('small',a.address)]),
      h('div',{class:'row-buttons'},[button('Sửa',()=>edit(a)),button('Xóa',()=>render('Xóa địa chỉ',message(a.address),button('Xác nhận xóa',async()=>{
       try{await api.account('/addresses/'+esc(a.id),'DELETE');await account('addresses')}catch(e){fail(e)}
      },'main'),'addresses'))]),
     ]))),button('Thêm địa chỉ',()=>edit(),'main'),'account')
    }
    if(tab==='wallet'){
     await syncOfferData();if(!current())return
     return render('Ví voucher',saved.length?stack(saved.map(o=>h('div',{class:'row'},[h('b',o.promotionCode),button('Dùng mã',()=>{code=o.promotionCode;cart()}),button('Bỏ lưu',async()=>{
      try{await api.account('/saved-vouchers/'+esc(o.promotionCode),'DELETE');await account('wallet')}catch(e){fail(e)}
     })]))):emptyState('bag','Chưa lưu mã nào','Lưu mã từ mục Voucher.'),button('Xem voucher',vouchers),'account')
    }
    if(tab==='wishlist'){
     const rows=await api.account('/wishlist');if(!current())return
     return render('Yêu thích',rows.length?stack(rows.map(r=>{
      const entry=findEntry(r.productId)
      return h('div',{class:'row wishlist-row'},[entry?h(ItemPhoto,{item:entry[0]}):null,h('span',{class:'line-text'},[h('b',label(r)),entry?.[1]?.unit?h('small',entry[1].unit):null]),entry?action(entry[1].parts?'combo-detail':'detail','Xem món','light',{'data-id':entry[0]}):null,
       button('Bỏ lưu',async()=>{try{await api.account('/wishlist/'+esc(r.productId),'DELETE');await account('wishlist')}catch(e){fail(e)}})])
     })):emptyState('heart','Chưa lưu món nào','Lưu từ trang chi tiết sản phẩm.'),null,'account')
    }
    render('Tài khoản',stack([
     h('h3',profile.name||profile.email),h('p',profile.email),
     ...[['profile','Thông tin cá nhân'],['addresses','Sổ địa chỉ'],['wallet','Ví voucher'],['wishlist','Yêu thích']].map(([id,title])=>button(title,()=>account(id))),
     button('Đơn của tôi',orders),button('Đăng xuất',logout),
    ]))
   }catch(e){if(current()){
    if(e.status===401){localStorage.removeItem('dop_customer_access_token');await refreshCount();return requireUser(()=>account(tab))}
    render('Tài khoản',notice(e,()=>account(tab)))
   }}
  }))
 }
 function watchInviteExpiry(g,current){
  const controller=new AbortController()
  events=controller
  const delay=Math.max(0,Date.parse(g.expiresAt)-Date.now()+50)
  const timer=setTimeout(()=>{
   if(current()&&!controller.signal.aborted&&isOpen())void openGroup(g.inviteCode)
  },delay)
  controller.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
 }
 function stopGroupEvents(){
  if(events){events.abort();events=null}
 }
 function rememberShopping(next,{select=false}={}){
  if(shopping&&shopping.code!==next.inviteCode&&!select)return
  if(!acceptsGroupSnapshot(shoppingSnapshot.value,next,next.inviteCode))return
  if(!next.isMember||isGroupFinished(next)){
   if(shopping?.code===next.inviteCode){shoppingSnapshot.value=null;publishShortcut();saveShopping(null);void refreshCount()}
   return
  }
  shoppingSnapshot.value=next
  shoppingFresh=true
  publishShortcut(next)
  saveShopping({code:next.inviteCode,mode:shopping?.code===next.inviteCode?shopping.mode:'personal'})
 }
 function touchGroup(next,{track=true,select=false}={}){
  if(!acceptsGroupSnapshot(group,next,next.inviteCode))return false
  group=next;groupFresh=true;checkoutAvailable.value=canCheckoutGroup(next)
  if(track)rememberShopping(next,{select})
  return true
 }
 function syncShoppingWatch(){
  // The open room and order history already own their own subscriptions.
  const roomView=['group','group-checkout','group-start','orders','order'].includes(active)
  const session=api.token(),code=shopping?.code,id=shoppingSnapshot.value?.id
  const eligible=!roomView&&session&&code&&id&&shoppingSnapshot.value.inviteCode===code&&!isGroupFinished(shoppingSnapshot.value)
  if(shoppingWatch&&(!eligible||shoppingWatch.code!==code||shoppingWatch.session!==session)){
   shoppingWatch.watch.stop();shoppingWatch=null
  }
  if(!eligible||shoppingWatch)return
  const scope={session,code,watch:null}
  const alive=()=>shoppingWatch===scope&&api.token()===session&&shopping?.code===code
  scope.watch=watchOrderUpdates({alive,stream:api.groupEvents,refresh:async()=>{if(alive())await restoreShopping()}})
  shoppingWatch=scope
  scope.watch.setGroups([id])
 }
 async function restoreShopping(){
  const prior=shopping??readGroupShopping(localStorage)
  const session=api.token()
  publishMode()
  if(!session){publishShortcut();return}
  if(!prior)return
  const ticket=++restoreNumber
  shoppingChecking=true
  const current=()=>ticket===restoreNumber&&api.token()===session&&shopping?.code===prior.code
  try{
   const g=await api.account('/group-orders/invite/'+esc(prior.code))
   if(!current()||g.inviteCode!==prior.code)return
   if(!g.isMember||isGroupFinished(g)){shoppingSnapshot.value=null;publishShortcut();saveShopping(null);await refreshCount();return}
   rememberShopping(g)
  }catch(e){
   if(!current())return
   shoppingFresh=false
   publishShortcut();publishMode()
   if(e.status===401||e.status===404){shoppingSnapshot.value=null;saveShopping(null);await refreshCount()}
  }finally{if(ticket===restoreNumber)shoppingChecking=false}
 }
 function resumeShopping(g){
  shopForGroup(g)
 }
 async function beginGroup({historyOnly=false}={}){
  if(!api.token())return sequence('group-start',()=>createGroupForm([]))
  return requireUser(()=>sequence('group-start',async current=>{
   try{
    await restoreShopping()
    const initial=await api.account('/group-orders')
    if(!current())return
    const history=shallowRef(initial)
    const room=shallowRef(shoppingSnapshot.value?.isMember&&!isGroupFinished(shoppingSnapshot.value)?shoppingSnapshot.value:null)
    const watched=()=>[...new Set([
     room.value&&!isGroupFinished(room.value)?room.value.id:null,
     ...history.value.filter(g=>ongoingOrder(g.order?.status)).map(g=>g.id),
    ].filter(Boolean))]
    const History=()=>h('div',{class:'stack'},groupHistoryRows(history.value,room.value&&!isGroupFinished(room.value)?room.value.id:undefined))
    const Body=()=>{
     const g=room.value
     return groupFlow([
      g&&!isGroupFinished(g)?h('h3','Nhóm đang hoạt động'):null,
      g&&(!isGroupFinished(g)||!g.isOwner)?sharedGroupRow(g):null,
      g&&canEditGroup(g)?h('div',{class:'cart-utilities'},[button('Tiếp tục mua nhóm',()=>resumeShopping(g),'main'),button('Mua cá nhân',cart)]):null,
      h(History),button('Tạo nhóm mới',()=>createGroupForm(history.value)),joinByCode(),
     ])
    }
    const HistoryOnly=()=>h('div',{class:'stack'},history.value.length?groupHistoryRows(history.value,undefined,false):[emptyState('orders','Chưa có đơn nhóm','Đơn do bạn đặt sẽ xuất hiện ở đây.')])
    if(historyOnly)render('Lịch sử đơn nhóm',h(HistoryOnly),button('Đặt hàng nhóm',()=>beginGroup()),'menu')
    else if(room.value)render('Đặt hàng nhóm',h(Body))
    else createGroupForm(history.value,h(History))
    startOrderWatch(current,async alive=>{
     const [next,nextRoom]=await Promise.all([api.account('/group-orders'),refreshSharedGroup(room.value,alive)])
     if(alive()){history.value=next;room.value=nextRoom}
     return watched()
    }).setGroups(watched())
   }catch(e){if(current())render(historyOnly?'Lịch sử đơn nhóm':'Đặt hàng nhóm',notice(e,()=>beginGroup({historyOnly})))}
  }))
 }
 const groupHistoryRows=(list,exclude,heading=true)=>list.filter(x=>x.id!==exclude).length?[heading?h('h3','Lịch sử đơn nhóm'):null,...list
  .filter(x=>x.id!==exclude).map(x=>h('button',{class:'history-row',type:'button',onClick:()=>openGroup(x.inviteCode)},[h('b',x.name),h('span',{'aria-live':'polite'},stateLabel(x.order?.status)),h('strong',money(x.order?.total??0))]))]:[]
 function joinByCode(){
  return validated('v43-group-invite-form',[{name:'invite',label:'Link hoặc mã mời',required:true,maxLength:500,
   rules:[value=>parseGroupInvite(value)?undefined:'Mã hoặc link chưa đúng. Hãy dán lại lời mời.']}],values=>{
   const invite=parseGroupInvite(values.invite)
   if(invite)void openGroup(invite)
  },{},[action(undefined,'Xem nhóm','light',{type:'submit',form:'v43-group-invite-form'})])
 }
 function createGroupForm(history,liveHistory){
  const create=v=>requireUser(async()=>{
   if(busy)return
   busy=true
   try{
    const created=await api.account('/group-orders','POST',{name:'Đơn nhóm DOP Mart',durationMinutes:Number(v.durationMinutes)})
    saveShopping({code:created.inviteCode,mode:'personal'});shoppingSnapshot.value=null
    touchGroup(created)
    await openGroup(created.inviteCode)
   }catch(e){fail(e)}finally{busy=false}
  })
  render('Đặt hàng nhóm',groupFlow([
   h('div',{class:'stack'},[h('h3','Tạo nhóm mới'),h('p','Mỗi người tự chọn món. Trưởng nhóm đặt một đơn chung.'),h('p',{class:'help'},'Món trong giỏ cá nhân được sao chép vào phần của bạn khi tạo nhóm.')]),
   validated('live-group-create',[{name:'durationMinutes',label:'Thời gian mở nhóm',type:'select',options:['15','30','60'],optionLabels:{15:'15 phút',30:'30 phút',60:'60 phút'},required:true}],create,
    {initialValues:{durationMinutes:'30'}},[submitAction('live-group-create','Tạo nhóm')]),
   h('section',{class:'stack group-join-section'},[h('h3','Có mã hoặc link mời?'),joinByCode()]),...(liveHistory?[liveHistory]:groupHistoryRows(history)),
  ]),null,'menu',{hash:'dat-hang-nhom'})
 }
 function enterGroupCheckout(current,checkoutStep,reviewNotice='',previousTotal){
  active='group-checkout'
  const room=group,code=room.inviteCode
  if(pending&&pending.groupId!==room.id){
   showGroupCheckoutPage({title:'Nhận hàng',code,step:'receiving',groupName:room.name,
    body:message('Hãy kiểm tra kết quả lần đặt trước trong đúng giỏ hàng.','attention'),back:()=>leaveGroupCheckoutPage(code)})
   return
  }
  if(checkoutScope!==room.id){checkoutScope=room.id;draft={};codeVoucherReset()}
  if(pending?.groupId===room.id)return showPayment(room.id)
  quote=null
  return groupDelivery(room.id,()=>current()&&active==='group-checkout'&&isOpen(),
   reviewNotice||(checkoutStep==='payment'?'Kiểm tra lại thông tin nhận hàng và tổng tiền trước khi thanh toán.':''),previousTotal)
 }
 function openGroup(code,{focusPicker=false,checkoutStep,reviewNotice='',previousTotal,review=false}={}){
  if(!/^[A-Za-z0-9_-]{1,200}$/.test(code))return beginGroup()
  if(!api.token())savePendingInvite(code,checkoutStep)
  return requireUser(()=>sequence(checkoutStep?'group-checkout':'group',async current=>{
   reviewRoom=review||isGroupReviewEntry(code)
   readyConfirm=false;exitConfirm=false;removeTarget='';groupError='';inviteOpen=false;rosterOpen=matchMedia('(min-width:901px)').matches;pickerOpen=focusPicker||rosterOpen;groupFresh=false;connected=false;checkoutAvailable.value=false
   if(checkoutStep){
    showGroupCheckoutPage({title:'Đang tải nhóm',code,step:checkoutStep,
     body:message('Đang kiểm tra giỏ hàng nhóm…'),back:()=>leaveGroupCheckoutPage(code)})
   }else if(group?.inviteCode!==code){
    group=null
    showGroupRoomPage({code,title:'Đặt hàng nhóm',body:message('Đang tải nhóm…')})
   }
   try{
    const next=await api.account('/group-orders/invite/'+esc(code))
    if(!current())return
    touchGroup(next,{select:!!next.isMember})
    if(checkoutStep){
     if(!canCheckoutGroup(group))return leaveGroupCheckoutPage(code)
     enterGroupCheckout(current,checkoutStep,reviewNotice,previousTotal)
    }else drawGroup('',focusPicker?'#live-group-product':undefined)
    if(next.isMember&&!isGroupFinished(next))subscribe(next.id,current)
    else if(!next.isMember&&groupIsOpen(next))watchInviteExpiry(next,current)
   }catch(e){
    if(!current())return
    if(e.status===401){localStorage.removeItem('dop_customer_access_token');publishShortcut();savePendingInvite(code,checkoutStep);return requireUser(()=>openGroup(code,{checkoutStep}))}
    if(checkoutStep){
     showGroupCheckoutPage({title:'Không tải được nhóm',code,step:'receiving',
      body:notice(e,()=>openGroup(code,{checkoutStep:'receiving'})),back:()=>leaveGroupCheckoutPage(code)})
    }else showGroupRoomPage({code,title:'Đặt hàng nhóm',body:notice(e,()=>openGroup(code))})
   }
  }))
 }
 function codeVoucherReset(){code='';quote=null}
 function roomLink(g){
  const url=new URL(location.pathname,location.origin)
  url.hash='tham-gia/'+g.inviteCode
  return url.href
 }
 function subscribe(id,current){
  const controller=new AbortController()
  events=controller
  let inFlight=null,recheck=false,lastEvent=0,lastSnapshot=Date.now(),retry=1000,stream
  const alive=()=>current()&&!controller.signal.aborted&&(active==='group'||active==='group-checkout')&&isOpen()
  const uiStatus=()=>{
   const clock=groupCheckoutHost.querySelector('[data-group-clock]')
   if(clock&&group?.id===id)clock.textContent=groupClock(group)
   const connection=groupCheckoutHost.querySelector('[data-group-connection]')
   if(connection)connection.textContent=!groupFresh?'Đang kết nối lại':connected?'Đồng bộ trực tiếp':'Đồng bộ định kỳ'
  }
  async function refresh(){
   if(!alive())return
   if(busy||inFlight){recheck=true;return}
   inFlight=(async()=>{
    try{
     const next=await api.account(groupPath(id))
     if(!alive())return
     if(!acceptsGroupSnapshot(group,next,next.inviteCode))return
     const changed=!groupFresh||next.revision!==group?.revision||next.status!==group?.status||
      next.order?.status!==group?.order?.status||next.checkoutInProgress!==group?.checkoutInProgress
     const selected=groupCheckoutHost.querySelector('#live-group-product')?.value
     lastSnapshot=Date.now()
     touchGroup(next)
     if(changed){
      if(active==='group')drawGroup(selected,undefined,true)
      else if(!canCheckoutGroup(next))return leaveGroupCheckoutPage(next.inviteCode)
     }
     if(isGroupFinished(next))controller.abort()
    }catch{
     if(alive()&&groupFresh){groupFresh=false;checkoutAvailable.value=false;if(active==='group')drawGroup(undefined,undefined,true)}
    }finally{uiStatus()}
   })()
   try{await inFlight}finally{
    inFlight=null
    if(recheck&&!busy&&alive()){recheck=false;void refresh()}
   }
  }
  const visible=()=>{if(document.visibilityState==='visible')void refresh()}
  const timer=setInterval(()=>{
   if(!alive())return
   uiStatus()
   if(lastEvent&&Date.now()-lastEvent>35000)stream?.abort()
   if(document.visibilityState==='visible'&&(recheck||!connected||Date.now()-lastSnapshot>15000||group?.status==='OPEN'&&!groupIsOpen(group)))void refresh()
  },2500)
  document.addEventListener('visibilitychange',visible)
  window.addEventListener('online',visible)
  controller.signal.addEventListener('abort',()=>{
   clearInterval(timer);stream?.abort()
   document.removeEventListener('visibilitychange',visible)
   window.removeEventListener('online',visible)
  },{once:true})
  void (async()=>{
   while(alive()){
    stream=new AbortController();lastEvent=Date.now()
    try{
     await api.groupEvents(id,stream.signal,kind=>{
      if(!alive()||stream.signal.aborted)return
      lastEvent=Date.now();connected=true;retry=1000
      uiStatus();if(kind==='sync')void refresh()
     })
    }catch{/* Refresh below even when streaming is blocked by a proxy. */}
    if(!alive())break
    connected=false;uiStatus();void refresh()
    await new Promise(r=>setTimeout(r,retry))
    retry=Math.min(15000,retry*2)
   }
  })()
 }
 // Owner cancels the whole group; a member leaves it (their items go with them).
 async function removeMember(g,m){
  if(busy||!groupFresh)return
  busy=true
  const origin=view
  groupError=''
  try{
   await api.account(groupPath(g.id)+'/members/'+esc(m.id),'DELETE')
   removeTarget=''
   if(origin===view)notify('Đã xóa '+(m.customer?.name||'thành viên')+' khỏi nhóm')
  }catch{
   if(origin===view){removeTarget='';groupError='Chưa xóa được thành viên. Nhóm có thể đã chốt.'}
  }finally{busy=false}
  if(origin===view)return openGroup(g.inviteCode)
 }
 async function exitGroup(g){
  if(busy||!groupFresh)return
  busy=true
  const origin=view,owner=g.isOwner
  groupError=''
  try{
   await api.account(groupPath(g.id)+(owner?'/cancel':'/leave'),'POST')
   if(shopping?.code===g.inviteCode)saveShopping(owner?{code:g.inviteCode,mode:'personal'}:null)
   // A member who left is no longer in the group: forget it so "Nhóm đang hoạt động" and the header shortcut go away.
   if(!owner&&shoppingSnapshot.value?.id===g.id){shoppingSnapshot.value=null;publishShortcut();void refreshCount()}
   exitConfirm=false
   if(origin!==view)return
   notify(owner?'Đã hủy nhóm':'Đã rời nhóm')
   busy=false
   return owner?openGroup(g.inviteCode):beginGroup()
  }catch(e){
   if(origin===view){exitConfirm=false;groupError=e?.status===409?(owner?'Không thể hủy: nhóm đang thanh toán hoặc đã đặt đơn.':'Không thể rời: nhóm đã chốt.'):'Chưa thực hiện được. Thử lại sau.';drawGroup(undefined,undefined,true)}
  }finally{busy=false}
 }
 async function mutateGroup(tail,method,body){
  if(busy||!group||!groupFresh)return
  busy=true
  const g=group, origin=view
  groupError=''
  const selected=groupCheckoutHost.querySelector('#live-group-product')?.value
  try{
   const latest=await api.account(groupPath(g.id))
   if(origin!==view||active!=='group'||group?.id!==g.id)return
   touchGroup(latest)
   if(tail==='/extend'?!latest.isOwner||!groupIsOpen(latest):!canEditGroup(latest)||tail==='/ready'&&!latest.itemCount)throw Error('Nhóm đã chốt hoặc hết hạn. Không thể sửa.')
   await api.account(groupPath(g.id)+tail,method,body)
   if(tail==='/ready'&&origin===view)readyConfirm=false
  }catch{
   if(origin===view)groupError=tail==='/ready'
    ?'Chưa thể chốt phần của bạn. Hãy kiểm tra tồn kho và trạng thái nhóm trước khi thử lại.'
    :tail==='/extend'?'Không thể gia hạn nhóm.':'Không cập nhật được số lượng. Có thể tồn kho không đủ hoặc nhóm đã chốt.'
  }
  finally{
   try{
    if(origin===view&&group?.id===g.id&&active==='group'&&isOpen()){
     const next=await api.account(groupPath(g.id))
     if(origin===view&&active==='group'&&isOpen()){touchGroup(next);drawGroup(selected,undefined,tail!=='/ready'&&!canCheckoutGroup(next))}
    }
   }catch{if(origin===view&&group?.id===g.id&&active==='group'&&isOpen()){groupFresh=false;drawGroup()}}
   finally{busy=false}
  }
 }
 function drawGroup(selected='',focus,preserve=false){
  const g=group
  if(!g)return
  // Only a fresh, owner-authorized lock advances. A deliberate Back stays on review.
  if(groupFresh&&canCheckoutGroup(g)&&!reviewRoom){
   const origin=view
   return enterGroupCheckout(()=>origin===view,'receiving')
  }
  const me=g.members?.find(x=>x.isMe)
  const open=groupIsOpen(g)
  const editable=groupFresh&&canEditGroup(g)
  const set=(productId,quantity,expectedQuantity,unitId='')=>mutateGroup('/items/'+esc(productId),'PUT',{quantity,expectedQuantity,unitId})
  if(!editable||!g.itemCount)readyConfirm=false
  if(!g.isMember)return showGroupRoomPage({code:g.inviteCode,title:g.name,
   body:groupFlow([h('section',{class:'stack native-group-task'},[message(stateLabel(g.status)),
    h('h3',open?(g.owner?.name??'Trưởng nhóm')+' mời bạn tham gia':'Nhóm không nhận thêm thành viên'),
    open?h('p','Nhóm mở đến '+new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(g.expiresAt))+'. Bạn chọn món, trưởng nhóm đặt đơn.'):h('p','Hãy nhờ trưởng nhóm gửi lời mời mới.')])]),
   foot:open?button('Tham gia nhóm',async()=>{
    if(busy||!groupFresh)return
    if(!groupIsOpen(group))return openGroup(g.inviteCode)
    busy=true
    try{await api.account('/group-orders/join','POST',{inviteCode:g.inviteCode});await openGroup(g.inviteCode)}
    catch(e){if(e.status===409)await openGroup(g.inviteCode);else fail(e)}finally{busy=false}
   },'main'):button('Về đặt hàng nhóm',()=>beginGroup())})
  const orderStatus=g.order?.status
  const terminal=isGroupFinished(g)
  const stage=g.status==='ORDERED'?3:g.status==='LOCKED'&&g.isOwner?2:1
  const teammates=g.members.filter(m=>!m.isMe)
  const waiting=teammates.filter(m=>!m.readyAt).map(m=>m.customer?.name||'Thành viên')
  const noItems=!me?.items.length
  const canExit=!terminal&&!g.order&&!g.checkoutInProgress&&(g.isOwner?(open||g.status==='LOCKED'):open)
  // Owner only, while the group is open: an idle colleague no longer has to block the lock.
  const canRemove=g.isOwner&&open&&groupFresh
  if(!canRemove)removeTarget=''
  if(!canExit)exitConfirm=false
  const finishLabel='Xác nhận chọn xong' // Storefront parity: same label with or without own items
  const roster=!terminal?h('section',{class:'stack native-group-roster','aria-label':'Giỏ hàng đồng nghiệp','data-testid':'group-cart-panel'},[
   h('div',{class:'group-roster-head'},[
    h('h3','Giỏ hàng đồng nghiệp'),
    h('p',{class:'group-ready-count'},g.members.filter(m=>m.readyAt).length+'/'+g.members.length+' người đã chốt'),
   ]),
   open&&waiting.length?h('p',{class:'group-waiting'},'Còn chọn: '+waiting.slice(0,2).join(', ')+(waiting.length>2?' và '+(waiting.length-2)+' người khác':'')):null,
   teammates.length?h('details',{class:'group-roster-details',open:rosterOpen,onToggle:e=>{rosterOpen=e.currentTarget.open}},[
    h('summary','Món của đồng nghiệp'),
    h('div',{class:'cart-lines'},teammates.map(m=>h('section',{key:m.id},[
     h('div',{class:'member-head'},[h('b',m.customer?.name||'Thành viên'),h('span',(m.customerId===g.ownerId?'Trưởng nhóm · ':'')+(m.readyAt?'Đã chốt':'Đang chọn'))]),
     m.items.length?rowLines(m.items,null,true,'cart-lines',!g.order):h('p','Chưa chọn món'),
     canRemove&&m.customerId!==g.ownerId?(removeTarget===m.id
      ?h('div',{class:'stack group-remove-confirm',role:'group','aria-label':'Xác nhận xóa '+(m.customer?.name||'thành viên')+' khỏi nhóm'},[
        h('p',{tabindex:-1},'Xóa '+(m.customer?.name||'thành viên')+' khỏi nhóm? Món họ đã chọn sẽ bị bỏ.'),
        h('div',{class:'cart-utilities'},[
         button('Xóa khỏi nhóm',()=>removeMember(g,m),'main',{disabled:!groupFresh}),
         button('Giữ lại',()=>{removeTarget='';drawGroup(selectedValue,undefined,true)}),
        ]),
       ])
      :button('Xóa khỏi nhóm',()=>{removeTarget=m.id;rosterOpen=true;drawGroup(selectedValue,'.group-remove-confirm p',true)},'light',{class:'group-exit-link'})):null,
    ]))),
   ]):h('p','Mời đồng nghiệp để cùng chọn món.'),
  ]):null
  const selectedValue=groupCheckoutHost.querySelector('#live-group-product')?.value??selected
  showGroupRoomPage({code:g.inviteCode,title:g.name,review:reviewRoom,body:groupFlow([
   groupToolbar(orderStatus&&!terminal?orderTracking(orderStatus,true):!terminal?groupSteps(stage):null,
   h('div',{class:'native-group-meta'},[
    h('div',{class:'group-room-status'},[
     h('div',[orderStatus&&!terminal?null:h('strong',{role:'status'},stateLabel(orderStatus||g.status)),
      open?h('span',{'data-group-clock':'','aria-label':'Thời gian còn lại'},groupClock(g)):null]),
     !terminal?groupConnection():null,
    ]),
    open?button('Mời đồng nghiệp',()=>{inviteOpen=!inviteOpen;drawGroup(selectedValue,undefined,true)},'light',{'aria-expanded':inviteOpen,'aria-controls':inviteOpen?'v43-group-invite':undefined}):null,
   ]),true),
   open&&inviteOpen?h('div',{class:'stack',id:'v43-group-invite'},[
    h('label',{for:'v43-invite-link'},'Link mời tham gia nhóm'),
    h('input',{id:'v43-invite-link',readOnly:true,value:roomLink(g),onFocus:e=>e.currentTarget.select()}),
    h('div',{class:'cart-utilities group-invite-actions'},[
     button('Sao chép link mời',()=>copy(roomLink(g))),
     g.isOwner?button('Gia hạn 30 phút',()=>mutateGroup('/extend','POST',{minutes:30}),'light',{disabled:!groupFresh}):null,
    ]),
   ]):null,
   h('div',{class:['native-group-grid',{'has-roster':roster}]},[
    h('section',{class:'stack native-group-task'},[
     !terminal&&!g.order?h('h3','Giỏ hàng của bạn'):null, // storefront parity
     !terminal&&!g.order&&me?.items.length?rowLines(me.items,editable&&!readyConfirm?(r,n)=>set(r.productId,n,r.quantity,r.unitId):null,true):null,
     open&&!me?.items.length&&!readyConfirm?h('p','Bạn chưa chọn món.'):null,
     groupError?h('p',{role:'alert'},groupError):null,
     open&&me?.readyAt?message('Bạn đã chốt. Đang chờ đồng nghiệp.'):null,
     g.status==='LOCKED'&&!g.isOwner?h('section',{role:'status',class:'stack'},[
      h('h3','Giỏ hàng đã khóa'),h('p',g.checkoutInProgress?'Trưởng nhóm đang đặt hàng.':'Chờ trưởng nhóm đặt hàng.'),
     ]):null,
     g.status==='EXPIRED'?message('Nhóm hết giờ, chưa có đơn. Nhờ trưởng nhóm tạo nhóm mới.'):null,
     g.status==='CANCELLED'?message(g.isOwner?'Bạn đã hủy nhóm. Không có đơn được tạo; giỏ cá nhân vẫn giữ nguyên.':'Trưởng nhóm đã hủy nhóm. Không có đơn được tạo.'):null,
   g.order?.id?h('div',{class:'stack'},[h('h3',terminal?'Đơn nhóm đã kết thúc':'Đã đặt đơn nhóm'),h('p','Mã đơn: '+g.order.id)]):null,
   g.order?h('div',{class:'summary'},[...totals(g.order),pair(orderStatus==='cancelled'?'Giá trị đơn trước khi hủy':'Tổng thanh toán COD',money(g.order.total),'price-row grand'),orderStatus==='cancelled'?h('p',{class:'help'},'Không cần thanh toán.'):null]):null,
   g.order&&(!g.isOwner||me?.items.length)?h('div',{class:'stack'},[h('h3','Phần của bạn'),me?.items.length?rowLines(me.items,null,true,'group-own-receipt',false):h('p','Bạn không chọn món trong đơn này.')]):null,
   g.order&&!g.isOwner?h('details',{class:'group-review group-tracking-link'},[h('summary','Lưu link theo dõi đơn nhóm'),h('div',{class:'stack'},[
    h('label',{for:'v43-invite-link'},'Link theo dõi đơn nhóm'),h('input',{id:'v43-invite-link',readOnly:true,value:roomLink(g),onFocus:e=>e.currentTarget.select()}),
    button('Sao chép link theo dõi',()=>copy(roomLink(g))),
   ])]):null,
   editable&&readyConfirm?h('section',{class:'stack group-ready-confirm',role:'group','aria-label':'Xác nhận chốt món'},[
    h('h3',{tabindex:-1},noItems?'Chốt mà không lấy món?':'Chốt phần của bạn?'),h('p',noItems?'Bạn không có món trong đơn này. Giỏ khóa khi mọi người đã chốt.':'Bạn không thể sửa món sau khi chốt. Giỏ khóa khi mọi người đã chốt.'),
    button('Quay lại chọn món',()=>{readyConfirm=false;groupError='';drawGroup(selectedValue,undefined,true)}),
   ]):null,
     editable&&!readyConfirm&&!exitConfirm?h('div',{class:'cart-utilities group-room-tools'},[
      button('Tiếp tục mua sắm',()=>shopForGroup(g),'main'),
     ]):null,
     !editable&&!terminal?button('Mua cá nhân',()=>{setShoppingMode('personal');void go('shelf',0)},'light',{class:'group-personal-link'}):null,
     canExit&&!exitConfirm&&!readyConfirm?button(g.isOwner?'Hủy nhóm':'Rời nhóm',()=>{exitConfirm=true;drawGroup(selectedValue,'.group-exit-confirm h3',true)},'light',{class:'group-exit-link'}):null,
     canExit&&exitConfirm?h('section',{class:'stack group-exit-confirm',role:'group','aria-label':g.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm'},[
      h('h3',{tabindex:-1},g.isOwner?'Hủy nhóm này?':'Rời nhóm này?'),
      h('p',g.isOwner?'Nhóm giải tán: món mọi người đã chọn trong nhóm sẽ bị xóa, không ai đặt đơn được nữa. Giỏ cá nhân giữ nguyên.':'Món bạn đã chọn trong nhóm sẽ bị bỏ. Bạn có thể vào lại bằng link mời khi nhóm còn mở.'),
      h('div',{class:'cart-utilities'},[
       button(g.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm',()=>exitGroup(g),'main',{disabled:!groupFresh}),
       button('Giữ nhóm',()=>{exitConfirm=false;drawGroup(selectedValue,'.group-exit-link',true)}),
      ]),
     ]):null,
     g.status==='LOCKED'&&g.isOwner?message(g.checkoutInProgress?'Đang xử lý đơn nhóm…':groupFresh?'Giỏ đã chốt. Kiểm tra thông tin nhận hàng trước khi thanh toán.':'Đang kết nối lại'):null,
    ]),
    roster,
   ]),
  ]),foot:terminal||g.status==='ORDERED'?(g.isOwner?[
   g.order?.id?button('Đơn của tôi',()=>orders(g.order.id),'main'):null,button('Lịch sử đơn nhóm',()=>beginGroup({historyOnly:true})),
  ]:null):[pair('Tổng đơn nhóm',money(g.total??0),'price-row grand'),editable?button(readyConfirm?'Xác nhận chốt':finishLabel,()=>{
   if(readyConfirm)return mutateGroup('/ready','POST')
   readyConfirm=true;drawGroup(selectedValue,'.group-ready-confirm h3',true)
  },'main',{disabled:!g.itemCount}):g.isOwner&&g.status==='LOCKED'?
   button('Đến nhận hàng',()=>openGroup(g.inviteCode,{checkoutStep:'receiving'}),'main',{disabled:!groupFresh||!canCheckoutGroup(g)}):null],focus,preserve})
 }
 return {authenticate,authNotice,cart,checkout,payment:()=>showPayment(),
  orders,vouchers,account,beginGroup,openGroup,invalidate,restoreShopping,setShoppingMode,shoppingForGroup,addToGroupBasket,
  groupEntry:async()=>{await cart();document.getElementById('cart-group-order')?.scrollIntoView({block:'start'});document.getElementById('cart-group-duration')?.focus({preventScroll:true})},
  keepGroupCurrent:()=>{if(shortcutSession&&shortcutSession!==api.token())publishShortcut();if(!busy&&!shoppingWatch&&active!=='group'&&active!=='group-checkout'&&shopping&&document.visibilityState==='visible')void restoreShopping()},
  groupBack:()=>group?.inviteCode?openGroup(group.inviteCode):beginGroup()}
}
