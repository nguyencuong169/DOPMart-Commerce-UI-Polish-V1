import GuestCheckoutPanel from '../../../../apps/storefront/src/components/checkout/GuestCheckoutPanel.vue'
import { readGuestAttempt } from '../../../../apps/storefront/src/utils/guestCheckout.ts'
import { GROUP_NAME_MAX_LENGTH, groupNameIssue } from '../../../../apps/storefront/src/utils/groupCreationIntent.ts'
import '../styles/guest-checkout.css'
import { sellerOrderFromSearch, sellerOrderLinkId } from '../../../../apps/storefront/src/utils/notificationDestination.ts'
import { captureCartArt } from './cartProductFlight'
// V43 presentation stays in its own drawer and form components. The server owns prices, stock and status.
import { computed, h, nextTick, onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'
import { needsCartQuantityReview } from '../../../../apps/storefront/src/utils/cartTotals.ts'
import { purchasePlan } from '../../../../apps/storefront/src/utils/productPurchase.ts'
import { recommendations } from '../../../../apps/storefront/src/utils/recommendations.ts'
import { liveLine } from '../services/liveCommerce'
import { watchOrderUpdates } from '../services/orderUpdates'
import { normalizeOrderStatus, orderProgress, orderStatusMessage } from '../../../../apps/storefront/src/utils/customerOrders.ts'
import { catalog, comboByKey, commerceRowItemId, wishlistItemId, knownItem, itemFor, liveCombos, liveNew, liveFeatured, liveCategories, liveUnitOptions } from '../domain/catalog'
import { artworkUrl } from '../services/liveCatalog'
import { acceptsGroupSnapshot,canCheckoutGroup,canEditGroup,groupBrowseLabel,groupDeliveryPhone,groupClock,groupIsOpen,isGroupFinished,readGroupShopping,writeGroupShopping,parseGroupInvite } from '../domain/groupCommerce'
import { clearRecentViews, readRecentViews } from '../domain/recentViews.ts'
import { groupSellerRows, readSellerSummary, readSellerOrders, scopedSellerCodes } from '../domain/seller'
import SellerVoucherForm from '../components/SellerVoucherForm.vue'
import CheckoutOffers from '../components/CheckoutOffers.vue'
import { money } from '../domain/format'
import { phoneField, voucherField } from '../forms/validation'
import CheckoutForm from '../forms/CheckoutForm.vue'
import PurchaseSummary from '../components/PurchaseSummary.vue'
import PaymentReviewTemplate from '../templates/PaymentReviewTemplate.vue'
import PaymentVoucher from '../components/PaymentVoucher.vue'
import SellerConsole from '../components/SellerConsole.vue'
import NotificationPreferences from '../components/NotificationPreferences.vue'
import CustomerWorkspace from '../components/CustomerWorkspace.vue'
import { customerSections } from './routes'
import OrderHistory from '../components/OrderHistory.vue'
import { defaultOrderHistoryFilters, exactOrderPath, orderHistoryPath, ORDER_HISTORY_SIZE } from '../domain/orderHistory'
import WishlistPanel from '../components/WishlistPanel.vue'
import { planRebuy } from '../domain/rebuy'
import ItemPhoto from '../components/ItemPhoto.vue'
import QuantityControl from '../components/common/QuantityControl.vue'
import StatusMessage from '../components/common/StatusMessage.vue'
import { glyph, action, smallAction, iconAction, emptyState, message, pair, stack, validated, submitAction } from './drawerViews'
import { showroomName } from '../domain/showroomName'
import SectionHubPage from '../pages/SectionHubPage.vue'
import VoucherPage from '../pages/VoucherPage.vue'
import PrepaidPage from '../pages/PrepaidPage.vue'
import PrepaidPayment from '../components/PrepaidPayment.vue'
import { prepaidFocusFromSearch, walletFocusFromSearch } from '../domain/notificationTarget'
import { parsePrepaidCode, readPrepaidQuote, readPrepaidSettlement } from '../domain/prepaid'
import { watchVoucherExpiry, voucherKey, voucherLabel, voucherExpired, voucherStatusLabel, voucherUseLabel } from '../domain/voucherCatalog'
import { groupSections } from './routes'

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
// Guest rows carry an exact product/unit key but no public product relation.
const sellerOf=row=>row.product && Object.hasOwn(row.product,'partnerStore')
 ?readSellerSummary(row.product.partnerStore):findItem(row.productId,row.unitId)?.partnerStore
const groupsBySeller=rows=>groupSellerRows(rows,sellerOf)
const hasPartner=rows=>rows.some(row=>Boolean(sellerOf(row)))
const selfDelivered=rows=>rows.some(row=>sellerOf(row)?.selfFulfilled===true)
const settlementSignature=order=>Array.isArray(order?.sellerOrders)
 ?order.sellerOrders.map(part=>[part.id,part.status]).map(x=>x.join(':')).join('|'):''
const partlyCancelled=order=>{
 const parts=readSellerOrders(order?.sellerOrders)
 return parts.some(p=>p.status==='cancelled')&&parts.some(p=>p.status!=='cancelled')
}
const remainingSettlement=order=>readSellerOrders(order?.sellerOrders)
 .reduce((sum,part)=>sum+(part.status==='cancelled'?0:part.total),0)
// Curated impulse add-ons (deals first, then new items) for Step 1 Cart.
const suggestions=rows=>{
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

export function createNativeCommerce({api,panel,go,registerSellerLeave,deferSellerExit,notify,addedToCart,close,copy,refreshCount,isOpen,drawer,makeId,showGroupRoomPage,showGroupCheckoutPage,leaveGroupCheckoutPage,isGroupReviewEntry,groupCheckoutHost,onGroupShortcut,onGroupMode=()=>{}}){
 let afterLogin=null, view=0, active='', rows=[], offers=[], partnerOffers=[], code='', voucherMode='auto', quote=null,draft={},pending=null
 let usePrepaid=false
 const prepaidBusy=ref(false),prepaidError=ref('')
 const setQuotedVoucher=fresh=>{
  if(fresh?.prepaid!=null&&!readPrepaidQuote(fresh))throw Error('Chưa kiểm tra được số dư thẻ. Vui lòng thử lại.')
  quote=fresh;code='appliedVoucherCode' in fresh?fresh.appliedVoucherCode||'':voucherMode==='manual'?code:''
 }
 const sellerCodes=shallowRef({})
 const sellerDraft=shallowRef(null), offersOpen=ref(false)
 const sellerDraftDirty=computed(()=>{
  if(!sellerDraft.value)return false
  const applied=sellerCodes.value, next=sellerDraft.value
  return [...new Set([...Object.keys(applied),...Object.keys(next)])]
   .some(key=>(next[key]??'').trim().toUpperCase()!==(applied[key]??''))
 })
 const sellerVoucherBusy=ref(false), sellerVoucherError=ref('')
 const sellerNeedsReview=computed(()=>sellerDraftDirty.value||!!sellerVoucherError.value||sellerVoucherBusy.value)
 const discardSellerEdit=()=>{sellerDraft.value=null;sellerVoucherError.value=''}
 let orderFilters=null,orderFilterOwner=null,rebuyDraft=null
 let unchecked=new Set(),cartSelectionOwner=undefined,cartUndo=null
 const cartKey=row=>idOf(row.productId,row.unitId)
 const cartStock=row=>{
  if(row.product?.active===false)return 0
  const inventory=row.product?.inventory
  const base=inventory?.availableQuantity??inventory?.quantity
  return Math.max(0,Math.min(99,Math.floor(row.availableUnitStock??
   (base==null?(findItem(row.productId,row.unitId)?.available??row.stock??0):base/(row.unitMultiplier||1)))))
 }
 const inStock=row=>cartStock(row)>0
 const checked=row=>inStock(row)&&(api.token()?!unchecked.has(cartKey(row)):row.checked!==false)
 const chosenRows=()=>rows.filter(checked)
 const needsQtyReview=()=>chosenRows().some(row=>needsCartQuantityReview(row.quantity,cartStock(row)))
 function syncCartSelection(prune=true){
  const owner=api.token()
  if(cartSelectionOwner!==owner){cartSelectionOwner=owner;unchecked.clear();cartUndo=null}
  if(prune){const ids=new Set(selection(rows));unchecked=new Set([...unchecked].filter(id=>ids.has(id)))}
 }
 function markCartRows(targets,flag){
  const ids=new Set(selection(targets))
  if(api.token()){
   for(const id of ids)flag?unchecked.delete(id):unchecked.add(id)
  }else{
   rows=rows.map(row=>ids.has(cartKey(row))?{...row,checked:flag}:row)
   api.setGuestCartChecks(new Set(selection(rows.filter(row=>row.checked!==false))))
  }
 }
 function recheckCartLine(item){
  syncCartSelection(false)
  if(api.token())unchecked.delete(liveLine(item).id)
 }
 const voucherFeedback=ref(''),quickVoucherFeedback=ref(false),voucherApplying=ref(false)
 let voucherInputRevision=0
 function clearVoucherFeedback(){voucherFeedback.value='';voucherInputRevision++}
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
 const prepaidResumeKey='dop-v43-pending-prepaid'
 function readPrepaidResume(){
  try{
   const item=JSON.parse(sessionStorage.getItem(prepaidResumeKey)??'null')
   if(!item||!Number.isFinite(item.expires)||item.expires<Date.now())return null
   if(item.claim)return {claim:true,code:parsePrepaidCode(item.code)}
   const focus=item.focus?.purchaseId?prepaidFocusFromSearch('purchase='+item.focus.purchaseId):item.focus?.cardId?prepaidFocusFromSearch('card='+item.focus.cardId):null
   if(typeof item.selection?.planId==='string'&&['self','gift'].includes(item.selection.mode))return {selection:item.selection,focus}
   if(focus)return {focus}
  }catch{}
  return null
 }
 function savePrepaidResume(value){
  try{if(value)sessionStorage.setItem(prepaidResumeKey,JSON.stringify({...value,expires:Date.now()+15*60_000}));else sessionStorage.removeItem(prepaidResumeKey)}catch{}
 }
 const authNotice=()=>readPrepaidResume()?.claim?'Đăng nhập hoặc tạo tài khoản để nhận thẻ trả trước.':
  pendingInvite()?(pendingCheckout()?'Đăng nhập để tiếp tục kiểm tra đơn nhóm.':'Đăng nhập để xem lời mời và tham gia nhóm.'):''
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
 const customerPage=(section,title,body,foot=null,back='account-back',options={})=>{
  const navigate=id=>{
   if(id===section||deferSellerExit(()=>navigate(id)))return
   return id==='orders'?orders():account(id)
  }
  const route=customerSections.find(row=>row.id===section)
  return render(title,h(CustomerWorkspace,{current:section,onNavigate:navigate},{default:()=>body}),
   foot,back,{customer:true,signature:true,layer:section==='orders'?'orders':'account',hash:route.slug,...options})
 }
 const fail=e=>notify(errorText(e))
 function sequence(name,draw){
  clearVoucherFeedback()
  stopGroupEvents();stopOrderWatch()
  active=name
  syncShoppingWatch()
  const epoch=++view
  return draw(()=>epoch===view)
 }
 const accountResumeKey='dop-v43-pending-account-route'
 const receiptKey='dop-v43-personal-receipt-key'
 function rememberReceipt(key){
  try{if(key)sessionStorage.setItem(receiptKey,key);else sessionStorage.removeItem(receiptKey)}catch{}
 }
 function pendingReceipt(){try{return sessionStorage.getItem(receiptKey)}catch{return null}}
 function setAccountResume(route){
  try{if(route)sessionStorage.setItem(accountResumeKey,route);else sessionStorage.removeItem(accountResumeKey)}catch{}
 }
 function accountResume(){
  try{
   const route=sessionStorage.getItem(accountResumeKey)??''
   const [accountSlug,query]=route.split('?')
   if(accountSlug==='vi-voucher'&&query)return ()=>account('wallet',walletFocusFromSearch(query))
   if(accountSlug==='gian-hang-cua-toi'&&query)return ()=>account('seller',sellerOrderFromSearch(query))
   const section=customerSections.find(row=>row.slug===route&&row.id!=='orders')
   if(section)return ()=>account(section.id)
   const match=/^don-hang(?:\/([A-Za-z0-9_-]+)(\/mua-lai)?|\?(active))?$/.exec(route)
   if(match)return ()=>orders(match[1],match[3]?'active':'all',Boolean(match[2]))
  }catch{}
  return null
 }
 function requireUser(next,resume=''){
  if(api.token())return next()
  setAccountResume(resume)
  afterLogin=next
  return go('login')
 }
 async function authenticate(mode,values){
  const {email,password,name}=values
  const imported=await api.authenticate(mode,{email,password,name})
  syncCartSelection(false);for(const id of imported)unchecked.add(id)
  await restoreShopping()
  await refreshCount()
  const invite=pendingInvite(),checkoutStep=pendingCheckout()
  const prepaidResume=readPrepaidResume()
  const next=afterLogin??(prepaidResume?()=>prepaid(prepaidResume):invite?()=>openGroup(invite,{checkoutStep}):accountResume());afterLogin=null;savePrepaidResume(null);savePendingInvite(null);setAccountResume('')
  if(next){await go('home');await next()}
  else{await go('home');await account()}
 }
 async function logout(){
  const session=api.token()
  let unverified=false
  try{await api.logout()}catch(e){unverified=e.status!==401;api.expire(session)}
  invalidate();rows=[];draft={};pending=null;codeVoucherReset();group=null;checkoutScope='';readyConfirm=false;inviteOpen=false;offers=[];partnerOffers=[];afterLogin=null;groupKeys.clear();saveShopping(null)
  shoppingSnapshot.value=null;publishShortcut();savePendingInvite(null);clearRecentViews(sessionStorage);setAccountResume('');savePrepaidResume(null);usePrepaid=false;prepaidError.value='';rememberReceipt(null);unchecked.clear();cartUndo=null;cartSelectionOwner=undefined;orderFilters=null;orderFilterOwner=null
  await refreshCount().catch(()=>{});close()
  notify(unverified?'Đã đăng xuất trên thiết bị. Chưa xác nhận được với máy chủ.':'Đã đăng xuất')
 }
 function invalidate(){++view;active='';readyConfirm=false;exitConfirm=false;removeTarget='';stopGroupEvents();stopOrderWatch();syncShoppingWatch()}
 function button(label,fn,variant='light',attrs={}){return action(undefined,label,variant,{onClick:fn,...attrs})}
 function notice(e,retry){return stack([message(errorText(e),'attention'),retry?button('Thử lại',retry):null])}
 const rowLines=(lines,edit,groupRows=false,css='cart-lines',showCurrentPrice=true,showChecks=false)=>h('div',{class:css},lines.map(r=>{
  const photo=commerceRowItemId(r)
  const thumbnail=photo===undefined?null:itemFor(photo)
  const item=idOf(r.productId,r.unitId),name=label(r)
  const unit=r.unitName??r.product?.unit??thumbnail?.unit??''
  const controlName=groupRows&&unit?name+' · '+unit:name
  const cap=showChecks?cartStock(r):Math.min(99,Number(r.availableUnitStock??findItem(r.productId,r.unitId)?.available??99))
  const isPicked=!showChecks||checked(r)
  const overCap=showChecks&&needsCartQuantityReview(r.quantity,cap)
  const unitPrice=price(r)
  return h('div',{class:['row cart-line',showChecks?'cart-select-line':null,!isPicked?'is-unchecked':null],key:item,'data-cart-key':showChecks?item:undefined},[
   showChecks?h('label',{class:'cart-line-check'},[h('input',{type:'checkbox',checked:isPicked,disabled:busy,
    'aria-label':'Chọn '+name+(unit?' · '+unit:''),onChange:e=>toggleCartSelection([r],e.target.checked)})]):null,
   photo!==undefined?h(ItemPhoto,{item:photo}):h('span',{class:'photo','aria-hidden':true}),
   h('div',{class:'line-text'},[
    h('b',name),
    edit?h('small',{class:'cart-line-meta'},[
     unit?h('span',{class:'cart-unit-pill'},unit):null,
     showCurrentPrice&&r.quantity>1?h('span',{class:'cart-unit-price'},money(unitPrice)+'/phần'):null,
     overCap?h('span',{class:'cart-stock-tag'},'Còn tối đa '+cap):null,
    ]):h('small',unit+(unit?' · ':'')+r.quantity+' phần'),
    edit?h('div',{class:'qty'},[h(QuantityControl,{name:controlName,quantity:r.quantity,limit:cap,onStep:step=>edit(r,Math.max(1,Math.min(cap,r.quantity+step)))})]):null,
   ]),
   h('div',{class:'row-buttons'},[showCurrentPrice?h('strong',money(r.quantity*unitPrice)):null,edit?iconAction(undefined,'Xóa '+controlName,'trash',{onClick:()=>showChecks?removeCartRows([r]):edit(r,0)}):null]),
  ])
 }))
 const groupedRowLines=(lines,edit,groupRows=false,showChecks=false,showCurrentPrice=true)=>hasPartner(lines)
  ?h('div',{class:'v43-seller-groups'},groupsBySeller(lines).map(seller=>h('section',{
   class:'v43-seller-group',key:seller.id??'dop','aria-label':'Bên bán: '+seller.name,
  },[
   h('h4',{class:'v43-seller-heading'},seller.name),
   rowLines(seller.rows,edit,groupRows,'cart-lines',showCurrentPrice,showChecks),
  ])))
  :rowLines(lines,edit,groupRows,'cart-lines',showCurrentPrice,showChecks)
 async function change(r,quantity){
  if(busy||quantity===r.quantity)return
  busy=true
  const origin=view
  try{await api.setQuantity(r,quantity);await refreshCount()}catch(e){fail(e)}finally{busy=false}
  if(view===origin&&active==='cart')await cart()
 }
 async function syncOfferData(){
  offers=[];partnerOffers=[]
  const snapshot=await api.voucherCatalog()
  const available=snapshot.offers.filter(o=>o.status==='available'&&!voucherExpired(o))
  offers=available.filter(o=>!o.partnerStoreId)
  partnerOffers=available.filter(o=>o.partnerStoreId)
 }
 function voucherError(place){return voucherFeedback.value&&quickVoucherFeedback.value===(place==='quick')?h(StatusMessage,{id:'live-voucher-error',tone:'error'},()=>voucherFeedback.value):null}
 function voucherUI(compactPayment=false){
  const Feedback=()=>voucherError('manual')
  const catalog=offers.filter(o=>!voucherExpired(o)).map(o=>{
   const discount=o.kind==='percent'?o.value+'%':o.kind==='shipping'?'Phí giao hàng':money(o.value)
   const isCurrent=!compactPayment&&code&&o.code===code
   if(!compactPayment){
    return h('div',{class:['cart-offer-row',isCurrent?'is-active':null],key:o.code},[
     h('div',{class:'line-text'},[h('b',o.code),h('small','Giảm '+discount+(o.minimum?' · Món nguyên giá từ '+money(o.minimum):''))]),
     button(isCurrent?'Đang dùng':'Áp dụng',()=>apply(isCurrent?'':o.code),'light',{'aria-label':(isCurrent?'Gỡ mã ':'Áp dụng ')+o.code}),
    ])
   }
   return h('div',{class:'row'},[
    h('div',{class:'line-text'},[h('b',o.code),h('small',discount+(o.minimum?' · Món nguyên giá từ '+money(o.minimum):''))]),
    h('div',{class:'row-buttons'},[button('Áp dụng '+o.code,()=>apply(o.code))]),
   ])
  })
  if(!compactPayment){
   return h('div',{class:'cart-voucher-panel',onInput:clearVoucherFeedback},[
    h('p',{class:'help'},'Voucher chỉ tính món lẻ nguyên giá DOP Mart.'),
    code?h('div',{class:'cart-voucher-active',role:'status'},[
     h('span',[voucherMode==='auto'?'Tự động áp dụng ':'Đang áp dụng ',h('strong',code)]),
     button('Gỡ mã',()=>apply(''),'light',{'aria-label':'Gỡ mã '+code}),
    ]):null,
    validated('live-voucher',[{...voucherField([]),label:'Nhập mã ưu đãi',rules:[]}],data=>apply(data.code),{compact:true,initialValues:{code}},[action(undefined,'Áp dụng','main',{type:'submit',form:'live-voucher'})]),
    h(Feedback),
    voucherMode!=='auto'?button('Tự động chọn mã tốt nhất',()=>apply('','auto'),'light'):null,
    !code&&quote&&voucherMode==='auto'?h('p',{class:'help'},'Chưa có mã phù hợp cho đơn này.'):null,
    catalog.length?h('div',{class:'cart-offer-list','aria-label':'Danh sách mã ưu đãi'},catalog):null,
   ])
  }
  return h('div',{class:'payment-voucher-body',onInput:clearVoucherFeedback},[
   validated('live-voucher',[{...voucherField([]),...(compactPayment?{label:'Nhập mã'}:{}),rules:[]}],data=>apply(data.code),{compact:true,initialValues:{code}},[action(undefined,'Áp dụng','light',{type:'submit',form:'live-voucher'})]),
   h(Feedback),
   compactPayment&&catalog.length?h('details',{class:'payment-more payment-offer-list'},[
    h('summary','Xem mã hiện có'),h('div',{class:'stack'},catalog),
   ]):null,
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
 // Apply Storefront's purchase plan to the V43 catalogue and the current basket.
 const storeProduct=item=>({
  id:item.sourceId,name:item.name,price:item.price,category:liveCategories.find(row=>row.value===item.cat)?.id??String(item.cat),brand:item.brand,
  oldPrice:item.originalPrice,inventory:{availableQuantity:item.onHand??((item.available??0)*(item.multiplier??1))},
  isFeatured:liveFeatured.includes(item.id),isNew:liveNew.includes(item.id),
 })
 const detailPlan=(item,basket,quantity)=>{
  const line=liveLine(item)
  const product=storeProduct(item)
  const unit=line.unitId?{id:line.unitId,multiplier:line.unitMultiplier,price:line.unitPrice}:null
  return purchasePlan(product,basket.map(row=>({id:cartKey(row),productId:row.productId,unitId:row.unitId??'',
   unitMultiplier:row.unitMultiplier,qty:row.quantity})),quantity,unit)
 }
 function buyNow(item,quantity,stillCurrent){
  if(!item?.sourceId||item.parts||shoppingForGroup()||busy||pending)return
  const wasGuest=!api.token()
  return requireUser(async()=>{
   const owner=api.token(),epoch=view
   const same=()=>owner===api.token()&&epoch===view&&!shoppingForGroup()&&(wasGuest||stillCurrent())
   if(!same()||busy||pending)return
   busy=true
   let ready=false
   try{
    const cart=await api.cartRows()
    if(!same())return
    const plan=detailPlan(item,cart,quantity)
    if(!plan.canBuy)throw Error('Không đủ tồn kho cho quy cách này.')
    if(plan.addQuantity>0)await api.add(item,plan.addQuantity,owner)
    if(!same())return
    const updated=await api.cartRows()
    if(!same())return
    const target=liveLine(item).id
    const line=updated.find(row=>cartKey(row)===target)
    if(!line||!inStock(line)||needsCartQuantityReview(line.quantity,cartStock(line)))throw Error('Quy cách này không còn đủ tồn. Kiểm tra lại giỏ hàng.')
    rows=updated;syncCartSelection()
    markCartRows(rows,false);markCartRows([line],true)
    await refreshCount().catch(()=>{})
    if(same())ready=true
   }catch(e){if(same())fail(e)}finally{busy=false}
   if(ready&&same())await checkout()
  })
 }
 const addPair=base=>{
  if(!base?.sourceId||base.parts||busy||pending)return
  const companionPool=Object.values(catalog).filter(item=>item.sourceId&&!item.baseId&&!item.unitKey?.startsWith('legacy-'))
  const byId=new Map(companionPool.map(item=>[item.sourceId,item]))
  const ranked=recommendations(companionPool.map(storeProduct),{mode:'pair',anchor:[storeProduct(base)],limit:3})
   .map(row=>byId.get(row.id)).filter(Boolean)
  if(!ranked.length)return notify('Chưa có món mua kèm phù hợp.')
  return sequence('detail-pair',async current=>{
   const mode=shoppingForGroup()?shopping?.code:null,owner=api.token(),epoch=shoppingEpoch
   const valid=()=>current()&&api.token()===owner&&shoppingEpoch===epoch&&((shoppingForGroup()?shopping?.code:null)===mode)
   const readBasket=async()=>{
    if(!mode)return api.cartRows()
    const room=await api.account('/group-orders/invite/'+esc(mode))
    if(!canEditGroup(room))throw Error('Giỏ nhóm đã chốt hoặc không còn khả dụng.')
    return room.members?.find(member=>member.isMe)?.items??[]
   }
   try{
    const initial=await readBasket()
    if(!valid())return
    const available=(item,basket)=>detailPlan(item,basket,1).canAdd
    const companion=shallowRef(ranked.find(item=>available(item,initial))??ranked[0])
    const working=ref(false),feedback=ref(''),hasAdded=ref(false)
    const canPair=()=>available(base,initial)&&available(companion.value,initial)
    const commit=async()=>{
     if(!valid()||working.value||hasAdded.value||busy)return
     working.value=true;busy=true;feedback.value=''
     let added=0
     const choices=drawer.querySelector('.detail-pair-choices')
     const art=[...captureCartArt(choices?.previousElementSibling??null),
      ...captureCartArt(choices?.querySelector(':checked')?.closest('label')??null)]
     try{
      const item=companion.value
      const basket=await readBasket()
      if(!valid())return
      if(!available(base,basket)||!available(item,basket))throw Error('Một trong hai món không còn đủ tồn.')
      for(const product of [base,item]){
       if(!valid())break
       if(mode){
        const result=await addToGroupBasket(product,1)
        if(!result.ok)throw Error(result.message)
       }else{await api.add(product,1,owner??undefined);recheckCartLine(product)}
       added++
      }
      if(!valid())return
      if(added===2){hasAdded.value=true;addedToCart('Đã thêm cả hai sản phẩm vào '+(mode?'giỏ nhóm.':'giỏ.'),Boolean(mode),art)}
     }catch(e){
      if(valid()){
       hasAdded.value=added>0
       feedback.value=added?'Đã thêm '+base.name+'; món mua cùng chưa được thêm. Vui lòng kiểm tra giỏ hàng.':errorText(e)
      }
     }finally{working.value=false;busy=false;if(added&&api.token()===owner)await refreshCount().catch(()=>{})}
    }
    const Body=()=>stack([
     h('section',{class:'row'},[h(ItemPhoto,{item:base.id}),h('div',{class:'line-text'},[h('b',base.name),h('small',base.unit)]),h('b',money(base.price))]),
     h('fieldset',{class:'stack detail-pair-choices'},[h('legend','Chọn món mua cùng'),...ranked.map(item=>h('label',{class:'row',key:item.sourceId},[
      h('input',{type:'radio',name:'detail-pair',checked:item.sourceId===companion.value.sourceId,
       disabled:working.value||hasAdded.value||!available(item,initial),onChange:()=>{companion.value=item;feedback.value=''}}),
      h(ItemPhoto,{item:item.id}),h('span',{class:'line-text'},[h('b',item.name),h('small',item.unit)]),h('b',money(item.price)),
     ]))]),
     !canPair()&&!hasAdded.value?message('Một trong hai món không còn đủ tồn.','attention'):null,
     feedback.value?message(feedback.value,'attention'):null,
     hasAdded.value&&!feedback.value?message('Đã thêm cả hai sản phẩm.'):null,
    ])
    const Footer=()=>h('div',{class:'detail-pair-footer'},[
     pair('Tổng hai món',money(base.price+companion.value.price)),
     hasAdded.value?action(mode?'browse-group':'cart',mode?'Xem giỏ nhóm':'Xem giỏ hàng'):
      button(working.value?'Đang thêm…':mode?'Thêm cả hai vào giỏ nhóm':'Thêm cả hai',commit,'main',{disabled:working.value||!canPair()}),
    ])
    render('Mua kèm',h(Body),h(Footer),'',{layer:'detail-pair'})
   }catch(e){if(valid())render('Mua kèm',notice(e,()=>addPair(base)),null,'',{layer:'detail-pair'})}
  })
 }
 const groupSteps=step=>h('ol',{class:'purchase-steps group-steps','aria-label':'Các bước đặt nhóm'},['Giỏ nhóm','Nhận hàng','Thanh toán'].map((text,i)=>h('li',{'aria-current':step===i+1?'step':undefined,class:{'step-done':step>i+1}},[h('span',{class:'step-number','aria-hidden':'true'},i+1),h('span',text)])))
 const totals=(q,promoCode=q?.promotionCode,prepaidAmount=0)=>q?[
  pair('Tạm tính',money(q.subtotal)),
  pair('Phí giao hàng',q.shippingFee?money(q.shippingFee):'Miễn phí'),
  q.merchandiseDiscount?pair(promoCode&&!readSellerOrders(q.sellerOrders).some(row=>row.partnerStoreId&&row.discount)?'Ưu đãi sản phẩm · '+promoCode:'Ưu đãi sản phẩm','−'+money(q.merchandiseDiscount)):null,
  q.shippingDiscount?pair('Ưu đãi vận chuyển','−'+money(q.shippingDiscount)):null,
  prepaidAmount?pair('Thanh toán bằng thẻ DOP Mart','−'+money(prepaidAmount)):null,
 ]:[]
 const sellerReceiptBreakdown=order=>{
  const sellers=readSellerOrders(order?.sellerOrders)
  if(!sellers.some(row=>row.partnerStoreId))return null
  return h('section',{class:'v43-seller-breakdown stack','aria-label':'Theo dõi theo bên bán'},[
   h('h3','Theo dõi theo bên bán'),
   h('p',{class:'help'},'Xem chi phí và mã đã áp dụng của từng phần đơn.'),
   ...sellers.map(part=>h('div',{class:'v43-seller-group stack',key:part.partnerStoreId??'dop'},[
    h('div',{class:'v43-seller-heading'},[h('strong',part.sellerName),part.status?h('small',stateLabel(part.status)):null]),
    pair('Tiền món',money(part.subtotal)),
    pair('Phí giao hàng',part.shippingFee?money(part.shippingFee):'Miễn phí'),
    part.discount?pair(part.voucherCode?'Giảm · '+part.voucherCode:'Giảm','−'+money(part.discount)):null,
    pair(part.status==='cancelled'?'Giá trị trước khi hủy':'Giá trị đơn',money(part.total)),
   ])),
  ])
 }
 const subtotalRow=(personal=false)=>{
  const pricing=personal?readPrepaidQuote(quote):null
  return pair(pricing?.applied?'COD cần trả':'Tổng cộng',money(pricing?quote.amountDue:quote?.total??sum(chosenRows())),'price-row grand')
 }
 async function apply(next,source='manual'){
  const value=next.trim().toUpperCase()
  const groupId=active==='group-checkout'?group?.id:null
  const selected=purchaseRows(groupId)
  const mode=source==='auto'?'auto':value?'manual':'none'
  if(!api.token())return requireUser(()=>apply(value,source))
  if(busy||pending||!selected.length||(!groupId&&needsQtyReview())||(!groupId&&active==='payment'&&usePrepaid))return
  clearVoucherFeedback()
  const owner=api.token(), origin=view, request=++quoteRequest, inputRevision=voucherInputRevision
  const current=()=>origin===view&&request===quoteRequest&&api.token()===owner
  quickVoucherFeedback.value=source==='quick'||source==='auto'
  busy=true;voucherApplying.value=true
  try{
   if(groupId)await verifyGroupCheckout(groupId)
   const fresh=await api.account(groupId?groupPath(groupId)+'/quote':'/quote','POST',{
    ...(groupId?{}:{productIds:selection(selected)}),code:mode==='manual'?value:undefined,autoVoucher:mode==='auto',...sellerPayload(selected),
    ...(!groupId?{includeVoucherRecommendation:mode!=='auto',usePrepaid:false}:{}),
   })
   if(!current())return
   voucherMode=mode;code=value;setQuotedVoucher(fresh);if(!groupId)usePrepaid=false
  }catch(e){
   if(current()&&inputRevision===voucherInputRevision){
    voucherFeedback.value=errorText(e)
    void nextTick(()=>{
     if(current()&&inputRevision===voucherInputRevision)drawer.querySelector('#live-voucher-error')?.scrollIntoView({block:'nearest'})
    })
   }
   return
  }finally{busy=false;voucherApplying.value=false}
  if(current()){
   if(active==='cart')drawCart()
   else if(active==='payment'||active==='checkout'||groupId)showPayment(groupId||undefined,undefined,{focus:'#payment-voucher-state',preserve:true})
  }
 }
 const ActiveGroupEntry=()=>{
  const room=shoppingSnapshot.value
  return room?.isMember&&!isGroupFinished(room)?h('section',{class:'stack cart-group-entry','aria-label':'Nhóm đang hoạt động'},[
   h('h3','Nhóm đang hoạt động'),sharedGroupRow(room),
  ]):null
 }
 // Both live V43 group entrypoints recover the same per-customer intent.
 // A lost response never causes a second room or a local cart mutation.
 const groupCreateBusy=ref(false)
 function createGroupNow(name,minutes){
  return requireUser(async()=>{
   if(busy||groupCreateBusy.value)return
   const session=api.token(), origin=view
   const current=()=>api.token()===session&&view===origin
   busy=true;groupCreateBusy.value=true
   try{
    const created=await api.groupCreate({name,durationMinutes:minutes},current)
    if(!current())return
    saveShopping({code:created.inviteCode,mode:'personal'});shoppingSnapshot.value=null
    touchGroup(created)
    await openGroup(created.inviteCode)
   }catch(e){
    if(current())notify('Chưa xác nhận được nhóm. Bấm Tạo nhóm để kiểm tra lại.')
    else if(!api.token()&&view===origin)fail(e)
   }finally{busy=false;groupCreateBusy.value=false}
  })
 }
 // Restore the exact original project name and duration when a committed
 // create has not yet been acknowledged.
 function useGroupCreateDraft(){
  const name=ref(''),duration=ref('30'),pendingCreate=ref(null),nameError=ref('')
  let mounted=true
  onBeforeUnmount(()=>{mounted=false})
  async function restore(){
   const pending=await api.loadPendingGroupCreate()
   if(!mounted)return
   pendingCreate.value=pending
   if(pending){name.value=pending.name;duration.value=String(pending.durationMinutes)}
  }
  onMounted(restore)
  const create=async (draftName,minutes)=>{
   nameError.value=pendingCreate.value?'':groupNameIssue(draftName)
   if(nameError.value)return false
   name.value=draftName
   await createGroupNow((pendingCreate.value?.name??draftName).trim(),minutes)
   await restore()
   return true
  }
  return {name,duration,pendingCreate,nameError,create}
 }
 const CartGroupEntry={setup(){
  const {name,duration,pendingCreate,nameError,create}=useGroupCreateDraft()
  const nameInput=ref(null)
  const submitCreate=async()=>{if(!await create(name.value,Number(duration.value)))await nextTick(()=>nameInput.value?.focus())}
  const joinOpen=ref(false),invite=ref(''),error=ref('')
  const join=event=>{
   event.preventDefault()
   const invitation=parseGroupInvite(invite.value)
   if(invitation)void openGroup(invitation)
   else{error.value='Mã hoặc link chưa hợp lệ.';document.getElementById('cart-group-code')?.focus()}
  }
  return()=>h('section',{id:'cart-group-order',class:'cart-group-entry','aria-labelledby':'cart-group-heading'},[
   h('div',{class:'cart-group-intro'},[h('h3',{id:'cart-group-heading'},'Gom đơn cùng đồng nghiệp'),h('p','Mỗi người chọn món. Trưởng nhóm đặt chung.')]),
   h('div',{class:'cart-group-controls'},[
    h('div',{class:'cart-group-name field'},[
     h('label',{for:'cart-group-name'},'Tên nhóm / dự án'),
     h('input',{id:'cart-group-name',ref:nameInput,value:name.value,required:true,maxlength:GROUP_NAME_MAX_LENGTH,placeholder:'Ví dụ: Team Marketing',
       disabled:groupCreateBusy.value||!!pendingCreate.value,'aria-invalid':nameError.value?'true':undefined,
       'aria-describedby':nameError.value?'cart-group-name-error':undefined,
       onInput:e=>{name.value=e.target.value;if(nameError.value)nameError.value=groupNameIssue(name.value)},
       onKeydown:e=>{if(e.key==='Enter'){e.preventDefault();void submitCreate()}}}),
     nameError.value?h('small',{id:'cart-group-name-error',class:'field-error',role:'alert'},nameError.value):null,
    ]),
    h('label',{class:'sr',for:'cart-group-duration'},'Thời gian mở nhóm'),
    h('select',{id:'cart-group-duration',value:duration.value,disabled:groupCreateBusy.value||!!pendingCreate.value,onChange:e=>{duration.value=e.target.value}},[15,30,60].map(v=>h('option',{value:String(v)},v+' phút'))),
    h('button',{type:'button',class:'btn light cart-group-cta',disabled:groupCreateBusy.value,onClick:submitCreate},'Tạo nhóm'),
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
 const sellerPayload=(selected,values=sellerCodes.value)=>{
  const codes=scopedSellerCodes(groupsBySeller(selected),values)
  return Object.keys(codes).length?{sellerVoucherCodes:codes}:{}
 }
 // A rejected seller voucher must never clear another issuer's identical code.
 function dropRejectedVoucher(error){
  if(!error.code?.startsWith('VOUCHER_'))return false
  const id=error.sellerStoreId
  if(id){
   if(!Object.hasOwn(sellerCodes.value,id))return false
   const next={...sellerCodes.value}
   delete next[id]
   sellerCodes.value=next
   discardSellerEdit()
  }else{
   if(!code||voucherMode!=='manual')return false
   code='';voucherMode='none'
  }
  quote=null
  return true
 }
 async function refreshCartQuote(current){
  const request=++quoteRequest
  const selected=chosenRows()
  if(!api.token()||!selected.length||needsQtyReview())return
  try{
   const fresh=await api.account('/quote','POST',{productIds:selection(selected),code:voucherMode==='manual'?code||undefined:undefined,autoVoucher:voucherMode==='auto',...sellerPayload(selected),includeVoucherRecommendation:voucherMode!=='auto',usePrepaid:false})
   if(current()&&request===quoteRequest)setQuotedVoucher(fresh)
  }catch(e){
   if(!current()||request!==quoteRequest)return
   quote=null;fail(e)
   if(dropRejectedVoucher(e))await refreshCartQuote(current)
  }
 }
 function toggleCartSelection(targets,flag){
  if(busy)return
  markCartRows(targets,flag)
  quote=null
  const origin=view
  drawCart(true)
  const current=()=>view===origin&&active==='cart'
  void refreshCartQuote(current).then(()=>{if(current())drawCart(true)})
 }
 async function removeCartRows(targets){
  if(busy||!targets.length)return
  const owner=api.token(),removed=[]
  busy=true
  try{
   for(const row of targets){
    if(owner!==api.token())return
    try{await api.setQuantity(row,0);removed.push(row)}catch(e){fail(e)}
   }
   if(removed.length&&owner===api.token()){
    const saved=cartUndo={owner,rows:removed,until:Date.now()+8000}
    setTimeout(()=>{if(cartUndo===saved){cartUndo=null;if(active==='cart')drawCart(true)}},8000)
    await refreshCount().catch(()=>{})
   }
  }finally{busy=false}
  if(active==='cart'&&owner===api.token())await cart()
 }
 async function restoreCartRows(){
  if(busy||!cartUndo||cartUndo.owner!==api.token()||Date.now()>cartUndo.until)return
  const {rows:removed,owner}=cartUndo
  cartUndo=null;busy=true
  try{
   for(const row of removed){
    if(api.token()!==owner)return
    const item=findItem(row.productId,row.unitId)
    if(!item)continue
    try{if(liveLine(item).id!==cartKey(row))throw Error('Quy cách cũ không còn khả dụng.');await api.add(item,row.quantity,owner);recheckCartLine(item)}catch(e){fail(e)}
   }
   await refreshCount()
  }finally{busy=false}
  if(active==='cart'&&owner===api.token())await cart()
 }
 function drawCart(preserve=false){
  const available=rows.filter(inStock),picked=chosenRows(),unknown=rows.filter(row=>!inStock(row))
  const all=available.length>0&&picked.length===available.length
  const pickedUnits=picked.reduce((n,row)=>n+row.quantity,0)
  const foot=rows.length?[subtotalRow(),action('checkout','Tiếp tục','main',{disabled:!picked.length||needsQtyReview()})]:null
  const g=shoppingSnapshot.value
  const title=g&&!isGroupFinished(g)?'Giỏ cá nhân':'Giỏ hàng'
  const undo=cartUndo&&cartUndo.until>Date.now()?h('div',{class:'undo-line',role:'status'},[
   h('span','Đã xóa '+cartUndo.rows.reduce((n,row)=>n+row.quantity,0)+' sản phẩm khỏi giỏ'),
   button('Hoàn tác',restoreCartRows),
  ]):null
  const basket=h('section',{class:'cart-basket','aria-label':'Sản phẩm trong giỏ hàng'},[
   available.length?h('div',{class:'cart-select-tools'},[
    h('div',{class:'cart-select-lead'},[
     h('label',{class:'cart-select-all'},[h('input',{type:'checkbox',checked:all,indeterminate:picked.length>0&&!all,
      disabled:busy,onChange:e=>toggleCartSelection(available,e.target.checked)}),h('span','Chọn tất cả ('+available.length+')')]),
     h('span',{class:'cart-picked-pill',role:'status'},picked.length?'Đã chọn '+pickedUnits+' món'+(picked.length<available.length?' · Giữ lại món chưa chọn':''):'Chưa chọn món thanh toán'),
    ]),
    button('Xóa đã chọn',()=>removeCartRows(picked),'light',{disabled:!picked.length||busy}),
   ]):null,
   available.length?groupedRowLines(available,change,false,true):null,
   needsQtyReview()?message('Vui lòng cập nhật số lượng sản phẩm theo tồn kho trước khi thanh toán.','attention'):null,
   unknown.length?h('section',{class:'cart-unavailable','aria-label':'Sản phẩm không khả dụng'},[
    h('h3','Sản phẩm không khả dụng'),h('p','Không tính vào đơn hàng. Bạn có thể xóa khỏi giỏ.'),
    ...unknown.map(row=>h('div',{class:'row',key:cartKey(row)},[
     h('div',{class:'line-text'},[h('b',label(row)),h('small',row.unitName??'')]),
     iconAction(undefined,'Xóa '+label(row),'trash',{onClick:()=>removeCartRows([row])}),
    ])),
   ]):null,
  ])
  const stepNote=h('div',{class:'cart-step-meta'},[
   h('p',{class:'cart-step-perks'},[
    glyph('ticket'),
    h('span',code&&quote?(voucherMode==='auto'?'Tự động áp dụng ':'Đã áp dụng ')+code:code?'Đang kiểm tra mã DOP '+code:selfDelivered(rows)?'Gian hàng tự giao phần đơn của mình · Mã ưu đãi ở bước Thanh toán':'Miễn phí giao văn phòng · Mã ưu đãi ở bước Thanh toán'),
   ]),
   h('div',{class:'cart-utilities'},[smallAction('orders','Đơn của tôi','case-entry',{},'orders')]),
  ])
  render(title,rows.length?h('div',{class:'cart-layout'},[
   h('div',{class:'cart-main'},[undo,basket,smallAction('more','Chọn thêm món','add-more',{},'plus')]),
   h('div',{class:'cart-side'},[
    suggestions(rows),
    h(ActiveGroupEntry),
    h(CartGroupEntry),
    stepNote,
   ]),
  ]):h('div',{class:'cart-empty-stage'},[
   undo,
   emptyState('cart','Giỏ hàng còn trống','Chọn món cho giờ nghỉ tiếp theo nhé.',[
    h('div',{class:'cart-empty-actions'},[
     action('browse','Xem sản phẩm'),
     smallAction('orders','Đơn của tôi','case-entry',{},'orders'),
    ]),
   ]),
   h(ActiveGroupEntry),
   h(CartGroupEntry),
  ]),foot,'',{layer:'cart',preserve})
 }
 async function cart(){
  if(!pending&&usePrepaid){usePrepaid=false;if(voucherMode==='none')voucherMode='auto';prepaidError.value=''}
  setShoppingMode('personal')
  if(checkoutScope&&checkoutScope!=='personal'&&!pending){checkoutScope='personal';codeVoucherReset();draft={}}
  return sequence('cart',async current=>{
   try{
    await Promise.all([restoreShopping(),api.cartRows().then(a=>{if(current()){rows=a;syncCartSelection()}})])
    if(!current())return
    quote=null
    await refreshCartQuote(current)
    if(current())drawCart()
   }catch(e){if(current())render('Giỏ hàng',notice(e,cart),null,'',{layer:'cart'})}
  })
 }
 const purchaseRows=groupId=>groupId?group?.items??[]:chosenRows()
 const purchaseItem=r=>{
   const photo=commerceRowItemId(r)
   const thumbnail=photo===undefined?null:itemFor(photo)
   const unit=r.unitName??r.product?.unit??thumbnail?.unit
   return h('div',{class:'summary-line purchase-summary-item',key:cartKey(r)},[
    photo!==undefined?h(ItemPhoto,{item:photo}):h('span',{class:'payment-photo-empty','aria-hidden':true}),
    h('span',{class:'line-text'},[h('b',r.quantity+' × '+label(r)),unit?h('small',unit):null]),
    h('strong',money(r.quantity*price(r))),
   ])

 }
 const groupedSummaryItems=selected=>hasPartner(selected)
  ?groupsBySeller(selected).map(seller=>h('section',{class:'v43-seller-group',key:seller.id??'dop','aria-label':'Bên bán: '+seller.name},[
   h('h4',{class:'v43-seller-heading'},seller.name),...seller.rows.map(purchaseItem),
  ]))
  :selected.map(purchaseItem)
 const summary=groupId=>h(PurchaseSummary,{count:purchaseRows(groupId).reduce((n,r)=>n+r.quantity,0)},{default:()=>h('div',{class:'summary'},[
  h('h3','Món đã chọn'),...groupedSummaryItems(purchaseRows(groupId)),
  ...(!groupId&&quote?totals(quote,code,readPrepaidQuote(quote)?.applied):[]),
 ])})
 const groupFlow=children=>h('div',{class:'stack native-group-flow'},children)
 const groupToolbar=(progress,meta,room=false)=>h('div',{class:['group-toolbar',{'group-room-toolbar':room}]},[progress,meta])
 function groupReview(){
  const g=group
  return h('details',{class:'cart-voucher group-review',open:matchMedia('(min-width:901px)').matches},[
   h('summary','Giỏ hàng nhóm · '+(g.itemCount??0)+' món'),
   h('div',{class:'cart-lines'},g.members.map(m=>h('section',{key:m.id},[
    h('div',{class:'member-head'},[h('b',m.customer?.name||'Thành viên'),h('span',m.readyAt?'Đã chốt':'Đang chọn')]),
    m.items.length?groupedRowLines(m.items,null,true):h('p','Chưa chọn món'),
   ]))),
  ])
 }
 const quoteFor=(groupId,values=sellerCodes.value,prepaidChoice=usePrepaid,mode=voucherMode)=>{
  const card=!groupId&&prepaidChoice
  return api.account(groupId?groupPath(groupId)+'/quote':'/quote','POST',{
   code:!card&&mode==='manual'&&purchaseRows(groupId).some(row=>!sellerOf(row))?code||undefined:undefined,
   autoVoucher:!card&&mode==='auto',...sellerPayload(purchaseRows(groupId),card?{}:values),
   ...(!groupId?{productIds:selection(chosenRows()),includeVoucherRecommendation:!card&&mode!=='auto',usePrepaid:prepaidChoice}:{}),
  })
 }
 const sellerVoucher=groupId=>()=>{
  const orders=readSellerOrders(quote?.sellerOrders).filter(row=>row.partnerStoreId&&row.voucherEligible)
  if(!orders.length||pending)return null
  const applyCodes=async ()=>{
   if(busy||pending||!quote||(!groupId&&usePrepaid))return
   const origin=view,owner=api.token()
   const current=()=>origin===view&&owner===api.token()&&
    (groupId?active==='group-checkout'&&group?.id===groupId:active==='payment')
   const values=scopedSellerCodes(groupsBySeller(purchaseRows(groupId)),sellerDraft.value??sellerCodes.value)
   busy=true;sellerVoucherBusy.value=true;sellerVoucherError.value=''
   try{
    if(groupId)await verifyGroupCheckout(groupId)
    const fresh=await quoteFor(groupId,values)
    if(!current())return
    sellerCodes.value=values;discardSellerEdit();setQuotedVoucher(fresh)
    busy=false;showPayment(groupId,undefined,{preserve:true,focus:'#checkout-offers-toggle'})
   }catch(e){
    if(current())sellerVoucherError.value=errorText(e)
   }
   finally{busy=false;sellerVoucherBusy.value=false}
  }
  return h(SellerVoucherForm,{orders,offers:partnerOffers,codes:sellerCodes.value,draft:sellerDraft.value??sellerCodes.value,
    dirty:sellerDraftDirty.value,busy:sellerVoucherBusy.value,error:sellerVoucherError.value,onApply:applyCodes,
    onEdit:next=>{sellerDraft.value=next;sellerVoucherError.value=''},
    onDiscard:()=>{discardSellerEdit();void nextTick(()=>document.getElementById('checkout-offers-toggle')?.focus({preventScroll:true}))},
  })
 }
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
   if(voucherMode==='manual')code=String(groupCheckoutHost.querySelector('#v43-group-voucher')?.value??'').trim().toUpperCase()
   try{
    await Promise.all([verifyGroupCheckout(groupId),syncOfferData().catch(()=>{})])
    const fresh=await quoteFor(groupId)
    if(current()){setQuotedVoucher(fresh);busy=false;showPayment(groupId,previousTotal)}
   }catch(e){if(current()){dropRejectedVoucher(e);error.value=errorText(e)}}
   finally{checking.value=false;busy=false}
  }
  const Delivery=()=>h('section',{class:'stack native-group-task group-receiving','aria-label':'Thông tin nhận hàng','aria-busy':checking.value},[
   h('h3','Thông tin giao hàng'),
   h('p','Trong nhóm, chỉ trưởng nhóm thấy thông tin này. Bên giao nhận được thông tin cần thiết để giao đơn.'),
   reviewNotice?h('p',{role:'status',class:'group-error'},reviewNotice):null,
   h('div',{onInput:e=>{
    const field=e.target?.name
    if(['name','phone','office'].includes(field))draft={...draft,[field]:e.target.value}
    if(e.target?.id==='v43-group-voucher'){code=e.target.value;voucherMode=code.trim()?'manual':'none'}
   }},[validated('v43-group-delivery',fields,valid,{initialValues:draft},[
    purchaseRows(groupId).some(row=>!sellerOf(row))?h('details',{class:'cart-voucher group-voucher',open:code?true:undefined},[
     h('summary','Mã ưu đãi DOP Mart'),h('div',{class:'field'},[
      h('label',{for:'v43-group-voucher'},'Mã ưu đãi'),
      h('input',{id:'v43-group-voucher',maxlength:50,placeholder:'Không bắt buộc',value:code,autocomplete:'off','aria-describedby':'v43-group-voucher-help'}),
      h('p',{id:'v43-group-voucher-help',class:'help'},'Tự động chọn mã tốt nhất khi kiểm tra tổng tiền. Mã DOP chỉ áp dụng cho món DOP Mart.'),
      h('div',{class:'row-buttons'},[
       button('Tự động chọn mã tốt nhất',()=>{voucherMode='auto';code='';const input=groupCheckoutHost.querySelector('#v43-group-voucher');if(input)input.value=''},'light'),
       button('Không dùng voucher',()=>{voucherMode='none';code='';const input=groupCheckoutHost.querySelector('#v43-group-voucher');if(input)input.value=''},'light'),
      ]),
     ]),
    ]):null,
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
  if(checkoutScope&&checkoutScope!=='personal'){codeVoucherReset();draft={}}
  checkoutScope='personal'
  if(!api.token()||readGuestAttempt(sessionStorage))return sequence('checkout',async current=>{
   try{
    rows=await api.cartRows();if(!current())return;syncCartSelection()
    const selected=chosenRows().map(row=>({productId:row.productId,unitId:row.unitId??'',quantity:row.quantity,name:label(row),unitName:row.unitName,unitPrice:price(row),partner:Boolean(sellerOf(row)),image:findItem(row.productId,row.unitId)?.image}))
    render('Đặt hàng nhanh',h(GuestCheckoutPanel,{rows:selected,apiBase:api.sellerBase,ready:true,
     onLogin:()=>requireUser(()=>checkout()),onBack:()=>cart(),onBrowse:()=>{go('shelf')},
     // Shared GuestCheckoutPanel already persists the verified residual cart.
     // Consumers only refresh their view; subtracting again deletes unchecked units.
     onPurchased:()=>{if(!api.token())void refreshCount().catch(()=>{})},
     onRestored:()=>{if(!api.token())void refreshCount().catch(()=>{})}
    }),null,'cart',{layer:'checkout'})
   }catch(e){if(current())render('Đặt hàng nhanh',notice(e,()=>checkout()),null,'cart',{layer:'checkout'})}
  })
  return requireUser(()=>sequence('checkout',async current=>{
   try{
    if(pending)return showPayment()
    const currentRows=await api.cartRows();if(!current())return;rows=currentRows;syncCartSelection()
    if(!chosenRows().length||needsQtyReview())return cart()
    const [profile,addresses]=await Promise.all([api.account('/profile'),api.account('/addresses'),syncOfferData().catch(()=>{})])
    while(current()){
     try{
      const fresh=await quoteFor()
      if(current())setQuotedVoucher(fresh)
      break
     }catch(e){
      if(!current()||!dropRejectedVoucher(e))throw e
      notify(errorText(e)+' Vui lòng kiểm tra lại tổng tiền.')
     }
    }
    if(!current())return
    if(showRenewedPayment===true)return showPayment()
    prepaidError.value=''
    personalReviewNotice=''
    const address=addresses[0]
    draft={name:draft.name??address?.recipient??profile.name??'',phone:draft.phone??address?.phone??profile.phone??'',office:draft.office??address?.address??'',note:draft.note??''}
    render('Thông tin nhận hàng',h('div',{class:'checkout-layout'},[
     h('section',{class:'stack delivery-info','aria-label':'Thông tin nhận hàng'},[
      h('div',{class:'checkout-card-head'},[
       h('h3','Người nhận & điểm giao'),
       !selfDelivered(chosenRows())?h('span',{class:'checkout-free-tag'},'Miễn phí văn phòng'):null,
      ]),
      addresses.length?h('div',{class:'saved-places live-saved-places',role:'group','aria-label':'Chọn nhanh từ Sổ địa chỉ'},[
       h('small',{class:'saved-places-label'},'Sổ địa chỉ đã lưu:'),
       h('div',{class:'saved-places-list'},addresses.map(a=>{
        const isCurrent=draft.office===a.address&&draft.name===a.recipient
        const chipTitle=[a.label||a.recipient,a.address].filter(Boolean).join(' · ')
        return button(chipTitle,()=>{
         draft={...draft,name:a.recipient,phone:a.phone,office:a.address};checkout()
        },'light',{'aria-pressed':isCurrent?'true':'false',class:['saved-place-chip',{'is-selected':isCurrent}]})
       })),
      ]):null,
      h(CheckoutForm,{live:true,owner:'personal',team:false,places:[],draft,onInput:e=>{const field=e.target?.name;if(['name','phone','office','note'].includes(field))draft={...draft,[field]:e.target.value}},onValid:values=>{draft=values;showPayment()}}),
     ]),summary(),
    ]),[subtotalRow(true),submitAction('checkout','Đến thanh toán')],'cart',{layer:'checkout'})
   }catch(e){if(current())render('Thông tin nhận hàng',notice(e,()=>checkout()),null,'cart',{layer:'checkout'})}
  }))
 }

 async function togglePrepaid(value){
  if(active!=='payment'||busy||pending||!readPrepaidQuote(quote)||value===usePrepaid)return
  const owner=api.token(),origin=view,request=++quoteRequest
  const current=()=>origin===view&&request===quoteRequest&&api.token()===owner&&active==='payment'
  busy=true;prepaidBusy.value=true;prepaidError.value=''
  try{
   const fresh=await quoteFor(undefined,{},value,value?'none':'auto')
   if(!current())return
   const checked=readPrepaidQuote(fresh)
   if(!checked||(!value&&checked.applied))throw Error('Chưa xác nhận được cách dùng số dư thẻ.')
   // Commit the alternative only after the server acknowledges the new quote.
   voucherMode=value?'none':'auto';code='';sellerCodes.value={};discardSellerEdit();offersOpen.value=false
   setQuotedVoucher(fresh);usePrepaid=value
  }catch(e){
   if(current())prepaidError.value=errorText(e)+' Vui lòng chọn lại trước khi xác nhận.'
   return
  }finally{busy=false;prepaidBusy.value=false}
  if(current())showPayment(undefined,undefined,{preserve:true,focus:'#v43-use-prepaid'})
 }
 function showPayment(groupId,previousTotal,panelOptions={}){
  if(groupId&&group?.id!==groupId)return
  const editGroup=()=>{if(!sendingGroup.value)void openGroup(group.inviteCode,{checkoutStep:'receiving'})}
  if(!draft.name||!draft.phone||!draft.office)return groupId?editGroup():checkout()
  active=groupId?'group-checkout':'payment'
  const selected=purchaseRows(groupId)
  const unresolved=message('Chưa xác nhận được kết quả lần gửi trước. Kiểm tra đơn hoặc gửi lại đúng thông tin.','attention')
  const showDop=selected.some(row=>!sellerOf(row))
  const eligible=new Set(readSellerOrders(quote?.sellerOrders).filter(row=>row.partnerStoreId&&row.voucherEligible).map(row=>row.partnerStoreId))
  const hasSeller=eligible.size>0
  if(!pending){
   const keep=values=>Object.fromEntries(Object.entries(values).filter(([id])=>eligible.has(id)))
   sellerCodes.value=keep(sellerCodes.value)
   if(!hasSeller)discardSellerEdit()
   else if(sellerDraft.value)sellerDraft.value=keep(sellerDraft.value)
  }
  const PaymentOffers=()=>{
   if(pending||(!showDop&&!hasSeller))return null
   if(!groupId&&usePrepaid)return h('p',{class:'help',role:'status'},'Đang dùng thẻ Gift. Bỏ chọn thẻ để dùng voucher.')
   const applied=(showDop&&code?1:0)+Object.keys(sellerCodes.value).length
   const status=sellerVoucherError.value?'Kiểm tra mã':sellerDraftDirty.value?'Chưa áp dụng':
    applied?applied+' mã đã áp dụng':'Thêm mã'
   return h(CheckoutOffers,{open:offersOpen.value,attention:sellerNeedsReview.value,status,
    onToggle:open=>{offersOpen.value=open}},{
    default:()=>[
     showDop?h(PaymentVoucher,{
      activeCode:code,activeDiscount:hasPartner(selected)?undefined:quote?.discount,recommendation:quote?.voucherRecommendation,
      scopeLabel:'Mã DOP Mart',eligibleSubtotal:quote?.voucherEligibleSubtotal,showDiscount:!hasPartner(selected),automatic:voucherMode==='auto',onAuto:()=>apply('','auto'),
      applying:voucherApplying.value,onApply:offer=>apply(offer,'quick'),onRemove:()=>apply('','quick'),
     },{default:()=>voucherUI(true),'quick-feedback':()=>voucherError('quick')}):null,
     hasSeller?h(sellerVoucher(groupId)):null,
    ],
   })
  }
  const prepaidQuote=groupId?null:readPrepaidQuote(quote)
  const PaymentPrepaid=()=>!pending&&prepaidQuote&&(prepaidQuote.balance||usePrepaid)?h(PrepaidPayment,{quote:prepaidQuote,checked:usePrepaid,busy:prepaidBusy.value,error:prepaidError.value,onToggle:togglePrepaid}):null
  const content=groupId?h('div',{class:'native-group-grid'},[
   h('section',{class:'stack delivery-info payment-method native-group-task'},[
    h('p',{class:'payment-choice'},h('strong','Thanh toán khi nhận hàng')),
    h('div',{class:'payment-delivery'},[h('h3','Thông tin nhận hàng'),h('p',draft.name),h('p',draft.phone),h('p',draft.office),draft.note?h('p',draft.note):null,
     !pending?button('Sửa thông tin nhận hàng',editGroup):null]),
    quote?h('div',{class:'summary'},[
     previousTotal!=null?message(previousTotal===quote.total?'Đã kiểm tra lại giá và ưu đãi. Hãy xác nhận tổng tiền bên dưới.':'Tổng COD đã đổi: '+money(previousTotal)+' → '+money(quote.total)+'.','attention'):null,
     ...totals(quote,code),
    ]):null,
    h(PaymentOffers),
    pending?unresolved:null,
   ]),groupReview(),
  ]):h(PaymentReviewTemplate,{
   recipient:draft.name,phone:draft.phone,address:draft.office,note:draft.note,pending:!!pending,
   quantity:selected.reduce((n,r)=>n+r.quantity,0),extraLines:hasPartner(selected)?0:Math.max(0,selected.length-3),
   coveredByPrepaid:!!prepaidQuote?.applied&&quote.amountDue===0,
   amountDue:prepaidQuote?quote.amountDue:undefined, prepaidApplied:prepaidQuote?.applied,
   onEditDelivery:()=>checkout(),
  },{
   'first-item':()=>hasPartner(selected)?groupedSummaryItems(selected):selected.slice(0,3).map(purchaseItem),
   'other-items':()=>selected.slice(3).map(purchaseItem),
   ...(quote?{costs:()=>totals(quote,code,prepaidQuote?.applied)}:{}),
   ...(!pending?{voucher:()=>h(PaymentOffers),prepaid:()=>h(PaymentPrepaid)}:{}),
   state:()=>[
    personalReviewNotice?message(personalReviewNotice,'attention'):null,
    pending?unresolved:null,
    pending?smallAction('orders','Kiểm tra đơn hàng của tôi','case-entry',{},'orders'):null,
   ],
  })
  const ConfirmGroup=()=>button(sendingGroup.value?'Đang xác nhận…':pending?'Kiểm tra lại lần gửi':'Xác nhận đặt hàng (COD)',
   ()=>submit(groupId),'main',{disabled:sendingGroup.value||(!pending&&(!checkoutAvailable.value||sellerNeedsReview.value))})
  if(groupId){
   return showGroupCheckoutPage({title:'Thanh toán',code:group.inviteCode,step:'payment',groupName:group.name,
    body:groupFlow([groupToolbar(groupSteps(3),groupConnection()),content]),
    foot:[pair('Tổng thanh toán',money(quote?.total??pending?.body.expectedTotal??0),'price-row grand'),h(ConfirmGroup)],
    back:editGroup,busy:sendingGroup})
  }
  const Confirm=()=>button(pending?'Kiểm tra lại lần gửi':'Xác nhận đặt hàng',()=>submit(),'main',{
   disabled:(!pending&&(sellerNeedsReview.value||voucherApplying.value||prepaidBusy.value||!!prepaidError.value||!quote))||busy,
   'aria-describedby':!pending&&sellerNeedsReview.value?'checkout-offers-status':undefined,
  })
  render('Thanh toán',content,[subtotalRow(true),h(Confirm)],'checkout',{layer:'payment',...panelOptions})
 }
 async function verifyGroupCheckout(id){
  const origin=view
  const current=await api.account(groupPath(id))
  if(origin!==view||group?.id!==id)throw Error('Nhóm đã thay đổi.')
  if(!touchGroup(current,{track:false})||!canCheckoutGroup(group))throw Error('Chỉ trưởng nhóm được thanh toán khi giỏ đã chốt và không có lần gửi đang xử lý.')
 }
 async function submit(groupId){
  if(busy||pending&&pending.groupId!==groupId||checkoutScope!==(groupId??'personal'))return
  if(!pending&&(!quote||sellerNeedsReview.value||(!groupId&&(prepaidBusy.value||prepaidError.value))))return
  if(groupId&&(group?.id!==groupId||active!=='group-checkout'))return
  const origin=view
  busy=true
  if(groupId)sendingGroup.value=true
  if(groupId&&!groupKeys.has(groupId))groupKeys.set(groupId,makeId())
  const prepaidQuote=groupId?null:readPrepaidQuote(quote)
  const body=pending?.body??{key:groupId?groupKeys.get(groupId):makeId(),recipient:draft.name,phone:draft.phone,
   address:draft.office+(draft.note?' · Ghi chú: '+draft.note:''),payment:'cod',code:code||undefined,
   expectedTotal:quote.total,reviewToken:quote.reviewToken,...sellerPayload(purchaseRows(groupId)),
   ...(!groupId?{productIds:selection(chosenRows()),
    ...(prepaidQuote?{usePrepaid,expectedPrepaidAmount:prepaidQuote.applied,expectedAmountDue:quote.amountDue}:{})}:{})}
  const previous=pending
  pending={body,groupId}
  const room=groupId&&group?.id===groupId?group.inviteCode:null
  let sent=false
  try{
   if(groupId&&!previous)await verifyGroupCheckout(groupId)
   if(groupId&&origin!==view){pending=previous;return}
   sent=true
   if(!groupId)rememberReceipt(body.key)
   const result=await api.account(groupId?groupPath(groupId)+'/checkout':'/checkout','POST',body)
   pending=null;draft={};codeVoucherReset();personalReviewNotice='';if(!groupId){usePrepaid=false;prepaidError.value=''}
   await refreshCount().catch(()=>{})
   if(room){if(origin===view)await leaveGroupCheckoutPage(room);return}
   rememberReceipt(null)
   showOrder(result,true)
  }catch(e){
   if(room){
    if(!sent&&!previous){pending=null;quote=null;busy=false;if(origin===view){await openGroup(room,{checkoutStep:'receiving'});fail(e)}return}
    let latest
    try{latest=await api.account(groupPath(groupId))}catch{/* Outcome remains uncertain. */}
    if(latest?.status==='ORDERED'){pending=null;draft={};codeVoucherReset();await refreshCount().catch(()=>{});if(origin===view)return leaveGroupCheckoutPage(room);return}
    if(latest?.status==='LOCKED'&&!latest.checkoutInProgress&&[400,401,404,409].includes(e.status)){
     const previousTotal=body.expectedTotal
     pending=null;quote=null;busy=false
     if(origin!==view)return
     const rejected=dropRejectedVoucher(e)
     return openGroup(room,{checkoutStep:'receiving',reviewNotice:rejected?e.message:'Đơn chưa được tạo. Kiểm tra lại giá, tồn kho và mã ưu đãi trước khi xác nhận.',previousTotal})
    }
   }else if(!previous&&[400,401,404,409].includes(e.status)){
    rememberReceipt(null)
    pending=null;quote=null;busy=false
    if(origin!==view)return
    dropRejectedVoucher(e)
    personalReviewNotice=e.code?e.message:'Đơn chưa được tạo. Kiểm tra lại giá và ưu đãi, rồi xác nhận lại.'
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
 const orderDate=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'medium'})
 function orderBody(o){
  const prepaid=readPrepaidSettlement(o)
  const codRemaining=prepaid?(partlyCancelled(o)&&Number.isSafeInteger(o.remainingAmountDue)?o.remainingAmountDue:prepaid.due):null
  const standaloneItems=(o.items??[]).filter(i=>!i.sourceComboId)
  const itemNames=standaloneItems.map(i=>pair(i.quantity+' × '+(i.productNameAtSale||findItem(i.productId)?.name||i.productId)+(i.unitName?' · '+i.unitName:''),money((i.unitPrice??0)*i.quantity)))
  const comboNames=(o.combos??[]).map(i=>pair(i.quantity+' × '+i.name,money(i.unitPrice*i.quantity)))
  const orderedCount=(o.combos??[]).reduce((n,c)=>n+(c.quantity||0),0)+standaloneItems.reduce((n,i)=>n+(i.quantity||0),0)
  return stack([
   h('section',{class:'content-card stack customer-order-hero'},[
    h('div',{class:'customer-order-hero-top'},[h('h3',{'aria-live':'polite',class:'customer-status-pill','data-status-key':normalizeOrderStatus(o.status).key},stateLabel(o.status))]),
    h('div',{class:'customer-order-reference'},[
    h('p',[o.createdAt?orderDate.format(new Date(o.createdAt)):'',o.groupOrder?.name??'Cá nhân'].filter(Boolean).join(' · ')),
    h('button',{type:'button',class:'customer-copy-reference',onClick:()=>copy(o.id),'aria-label':'Sao chép mã đơn '+o.id,title:'Sao chép mã đơn'},[glyph('copy'),h('span',o.id)]),
    ]),
    orderTracking(o.status,true),h('p',{class:'customer-order-status-note'},orderStatusMessage(o.status)),
   ]),
   h('section',{class:'content-card stack'},[
    h('div',{class:'customer-order-items-head'},[
     h('h3','Sản phẩm đã đặt'),
     orderedCount?h('span',{class:'payment-count'},orderedCount+' món'):null,
    ]),
    ...comboNames,...itemNames,
    ...(o.items??[]).filter(i=>i.sourceComboId&&o.combos?.some(c=>c.comboId===i.sourceComboId)).map(i=>pair(i.quantity+' × '+(i.productNameAtSale||findItem(i.productId)?.name||i.productId)+(i.unitName?' · '+i.unitName:''),'Thành phần combo','price-row customer-combo-part')),
   ]),
   h('section',{class:'content-card stack'},[h('h3','Chi phí đơn hàng'),...(o.subtotal==null?[]:totals(o)),o.discount&&!o.merchandiseDiscount&&!o.shippingDiscount?pair('Ưu đãi','−'+money(o.discount)):null,pair(o.status==='cancelled'?'Giá trị đơn trước khi hủy':partlyCancelled(o)?'Tổng lúc đặt':'Tổng cộng',money(o.total),'price-row grand'),
    partlyCancelled(o)?pair('Tổng phần đơn không hủy',money(remainingSettlement(o))):null,
    prepaid?pair('Thẻ DOP Mart đã dùng lúc đặt','−'+money(prepaid.applied)):null,
    o.prepaidRefunded>0?pair('Đã hoàn về thẻ',money(o.prepaidRefunded)):null,
    prepaid&&o.status!=='cancelled'?pair('COD cần trả',money(codRemaining),'price-row grand'):null]),
   sellerReceiptBreakdown(o),
   o.address?h('section',{class:'content-card stack'},[h('h3','Giao hàng'),h('div',{class:'customer-delivery-grid'},[h('p',{class:'customer-delivery-recipient'},[o.recipient,o.phone].filter(Boolean).join(' · ')),h('p',{class:'customer-delivery-address'},o.address)]),o.note?h('p',o.note):null]):null,
   o.status==='cancelled'?h('p',{class:'help'},'Không cần thanh toán.'):prepaid?(codRemaining===0?h('p',{class:'help'},'Thanh toán đủ bằng thẻ · Không thu khi giao'):null):h('p',{class:'help'},'Thanh toán khi nhận hàng'),
  ])
 }
 function showOrder(o,created=false,openRebuy=false){
  return sequence('order',current=>{
   const order=shallowRef(o)
   const review=shallowRef(null), selection=shallowRef(new Set()), result=ref('')
   const loading=ref(false), sending=ref(false), sealed=ref(false)
   const session=api.token()
   const alive=()=>current()&&isOpen()&&!!session&&api.token()===session
   const focus=selector=>requestAnimationFrame(()=>{if(alive())drawer.querySelector(selector)?.focus()})
   const detailHash='don-hang/'+esc(o.id)
   const orderOptions={layer:'order',orderId:o.id,hash:detailHash}
   const getPlan=()=>review.value?planRebuy(o,review.value.products,review.value.cart,selection.value):null
   function backToOrder(){
    if(sending.value)return
    if(rebuyDraft?.id===o.id)rebuyDraft=null
    review.value=null;result.value='';sealed.value=false
    drawDetail(true)
   }
   async function reviewAgain(){
    if(loading.value||sending.value||!alive())return
    sealed.value=false;result.value='';loading.value=true
    try{
     const data=await api.rebuySnapshot(session)
     if(!alive())return
     const plan=planRebuy(o,data.products,data.cart)
     const savedKeys=rebuyDraft?.id===o.id?[...rebuyDraft.keys].filter(k=>plan.lines.some(r=>!r.reason&&r.key===k)):null
     selection.value=new Set(savedKeys??plan.chosen.map(r=>r.key))
     rebuyDraft={id:o.id,keys:new Set(selection.value)}
     review.value=data
     render('Mua lại',h(RebuyScreen),h(RebuyFooter),'', {...orderOptions,hash:detailHash+'/mua-lai',presentation:'rebuy',signature:true,localBack:backToOrder})
    }catch(e){if(alive())result.value='Chưa kiểm tra được giá và tồn kho. Bạn có thể thử lại.'}
    finally{loading.value=false}
   }
   function setRebuy(key,checked){
    const next=new Set(selection.value)
    if(checked)next.add(key);else next.delete(key)
    selection.value=next;rebuyDraft={id:o.id,keys:new Set(next)};result.value=''
   }
   function toggleAllRebuy(availableRows){
    if(sending.value)return
    const allKeys=availableRows.map(r=>r.key)
    const allPicked=allKeys.every(k=>selection.value.has(k))
    const next=allPicked?new Set():new Set(allKeys)
    selection.value=next;rebuyDraft={id:o.id,keys:new Set(next)};result.value=''
   }
   async function confirmRebuy(plan){
    if(!alive()||sending.value||sealed.value||!plan.chosen.length||plan.conflicts.length)return
    sending.value=true;result.value=''
    let added=[], stopped=''
    try{
     const latest=await api.rebuySnapshot(session)
     if(!alive())return
     const verified=planRebuy(o,latest.products,latest.cart,selection.value)
     review.value=latest
     if(verified.signature!==plan.signature){
      result.value='Giá, quy cách, tồn kho hoặc giỏ đã thay đổi. Kiểm tra lại trước khi thêm.'
      return
     }
     for(const row of verified.chosen){
      if(!alive())break
      const outcome=await api.addRebuyLine(session,row,alive)
      if(outcome==='added'){unchecked.delete(idOf(row.productId,row.unitId));added.push(row);continue}
      stopped=outcome;break
     }
    }catch{stopped='failed'}
    finally{
     sending.value=false
     if(added.length||stopped==='unknown')void refreshCount()
    }
    if(!alive())return
    if(added.length||stopped==='unknown'){sealed.value=true;if(rebuyDraft?.id===o.id)rebuyDraft=null}
    const quantity=added.reduce((n,r)=>n+r.quantity,0)
    const completed=added.length?'Đã thêm '+quantity+' phần vào giỏ cá nhân: '+added.map(r=>r.quantity+' × '+r.name+(r.unit?' · '+r.unit:'')).join('; ')+'. ':''
    result.value=completed+(stopped==='unknown'?'Chưa xác nhận được món kế tiếp. Hãy kiểm tra giỏ trước khi thử lại.':
     stopped?'Các món chưa xác nhận không được tự gửi lại. Kiểm tra giỏ hoặc tải lại giá và tồn kho.':'')
    focus('.rebuy-result')
   }
   function resolveRebuyTarget(productId,unitId='',unitMultiplier){
    const rawList=review.value?.products??[]
    const raw=rawList.find(x=>x.id===productId)
    const activeOnSystem=!raw||raw.active!==false
    const artKey=commerceRowItemId({productId,unitId,unitMultiplier})
    const entry=findEntry(productId,unitId)
    const entryItem=entry?.[1]
    const photoItem=artKey!==undefined?artKey:entry?(entryItem.parts?entry[0]:Number(entry[0])):null
    const rawUnit=raw?.units?.find(u=>u.id===unitId)
    const fallbackImg=photoItem===null?artworkUrl(rawUnit?.imagePath??raw?.imagePath,'/api'):undefined
    let detail=null
    if(activeOnSystem&&entry){
     if(entryItem.parts){
      const comboKey=String(entry[0])
      if(comboByKey[comboKey])detail={act:'combo-detail',id:comboKey}
     }else{
      const baseId=entryItem.baseId??entryItem.id
      if(typeof baseId==='number'&&catalog[baseId]){
       const unitVariant=typeof photoItem==='number'&&photoItem!==baseId&&liveUnitOptions(baseId).includes(photoItem)?photoItem:undefined
       detail={act:'detail',id:baseId,...(unitVariant?{unit:unitVariant}:{})}
      }
     }
    }
    const unitPrice=rawUnit?.price??(typeof photoItem==='number'?catalog[photoItem]?.price:entryItem?.price)??raw?.price??null
    return {photoItem,fallbackImg,detail,activeOnSystem,unitPrice}
   }
   const detailAttrs=detail=>detail?{'data-act':detail.act,'data-id':detail.id,...(detail.unit?{'data-unit':detail.unit}:{})}:{}
   const renderPhoto=(target,fallbackText)=>target.photoItem!==null?h(ItemPhoto,{item:target.photoItem}):
    target.fallbackImg?h('img',{class:'api-pack',src:target.fallbackImg,alt:'',loading:'lazy'}):
    h('span',{class:'rebuy-photo-fallback'},fallbackText)
   function componentCard(p){
    const target=resolveRebuyTarget(p.productId,p.unitId,p.multiplier)
    const inner=[
     h('span',{class:'rebuy-part-photo','aria-hidden':'true'},[renderPhoto(target,'·')]),
     h('span',{class:'rebuy-part-body'},[
      h('b',{class:'rebuy-part-name'},p.name),
      h('span',{class:'rebuy-part-meta'},[
       h('span',{class:'rebuy-part-qty'},p.quantity+' × '+(p.unit||'phần')),
       Number.isInteger(target.unitPrice)?h('span',{class:'rebuy-part-price'},money(target.unitPrice)+'/'+(p.unit||'phần')):null,
      ]),
      h('span',{class:['rebuy-part-cta',target.detail?'is-online':'is-offline']},target.detail?'Xem chi tiết sản phẩm':'Không còn trên kệ'),
     ]),
     target.detail?h('span',{class:'rebuy-part-arrow','aria-hidden':'true'},'↗'):null,
    ]
    return h('li',{class:'rebuy-part-item',key:p.productId+':'+(p.unitId||'')},[
     target.detail
      ?h('button',{type:'button',class:'rebuy-part-card is-link',...detailAttrs(target.detail),'aria-label':'Xem chi tiết '+p.name,title:'Xem chi tiết '+p.name},inner)
      :h('div',{class:'rebuy-part-card is-static'},inner),
    ])
   }
   function productRow(r){
    const target=resolveRebuyTarget(r.productId,r.unitId)
    const checked=selection.value.has(r.key)&&!r.reason
    const id='v43-rebuy-'+encodeURIComponent(r.key)
    const checkId=id+'-check'
    const matched=r.comparison.includes('khớp đơn cũ')
    return h('li',{key:r.key,class:['rebuy-card',{'rebuy-row-picked':checked,'rebuy-row-disabled':!!r.reason,'rebuy-card-combo':r.combo}]},[
     h('div',{class:'rebuy-card-main'},[
      h('label',{class:'rebuy-check',for:checkId},[
       h('input',{id:checkId,type:'checkbox','aria-labelledby':id,checked,disabled:!!r.reason||sending.value,onChange:e=>setRebuy(r.key,e.target.checked)}),
      ]),
      target.detail
       ?h('button',{type:'button',class:'rebuy-photo is-link',...detailAttrs(target.detail),'aria-label':'Xem chi tiết '+r.name,title:'Xem chi tiết '+r.name},[renderPhoto(target,r.combo?'Combo':'·')])
       :h('span',{class:'rebuy-photo','aria-hidden':'true'},[renderPhoto(target,r.combo?'Combo':'·')]),
      h('div',{class:'line-text rebuy-main-copy',id},[
       h('div',{class:'rebuy-title-row'},[
        r.combo?h('span',{class:'rebuy-kind-badge'},'Combo'):null,
        target.detail
         ?h('button',{type:'button',class:'rebuy-title-link',...detailAttrs(target.detail),title:'Xem chi tiết '+r.name},[h('b',r.name),h('span',{class:'rebuy-title-arrow','aria-hidden':'true'},'↗')])
         :h('b',r.name),
       ]),
       h('div',{class:'rebuy-meta-row'},[
        h('span',{class:'rebuy-qty-pill'},r.quantity+' × '+(r.unit||'phần')),
        !r.reason&&r.quantity>1&&Number.isInteger(r.price)?h('span',{class:'rebuy-unit-price'},money(r.price)+'/'+(r.unit||'phần')):null,
       ]),
       r.reason?h('small',{class:'rebuy-reason'},r.reason):null,
      ]),
      !r.reason?h('span',{class:'rebuy-price'},[
       h('b',money(r.quantity*r.price)),
       Number.isInteger(r.oldPrice)&&r.oldPrice!==r.price?h('small',{class:'rebuy-old-price'},'Đơn cũ: '+money(r.quantity*r.oldPrice)):null,
      ]):null,
     ]),
     r.combo&&!r.reason&&r.components.length?h('div',{class:'rebuy-components'},[
      h('div',{class:'rebuy-components-head'},[
       h('div',{class:'rebuy-components-lead'},[
        glyph('bundle'),
        h('b','Trong combo hiện tại'),
        h('span',{class:'rebuy-components-count'},r.components.length+' món'),
       ]),
       r.comparison?h('span',{class:['rebuy-match-pill',matched?'is-matched':'is-changed']},r.comparison):null,
      ]),
      h('ul',{class:'rebuy-parts-grid','aria-label':'Thành phần của '+r.name},r.components.map(componentCard)),
     ]):null,
    ])
   }
   function RebuyScreen(){
    const plan=getPlan()
    if(!plan)return null
    const available=plan.lines.filter(r=>!r.reason)
    const unavailable=plan.lines.filter(r=>r.reason)
    const allPicked=available.length>0&&available.every(r=>selection.value.has(r.key))
    const shortCode='#'+o.id.slice(-6).toUpperCase()
    const groups=[
     ['Món có thể thêm',available.filter(r=>!r.combo),'Đã chọn sẵn đúng quy cách từ đơn trước. Bấm vào ảnh hoặc tên món để xem chi tiết.'],
     ['Combo',available.filter(r=>r.combo),'Kiểm tra bảng thành phần hiện tại bên dưới rồi tích chọn nếu muốn mua lại.'],
     ['Chưa thể thêm',unavailable,'Những mục này không tính vào tạm tính hiện tại.'],
    ]
    return h('div',{class:'rebuy-box','data-rebuy-order':o.id},[
     h('div',{class:'rebuy-toolbar'},[
      h('div',{class:'rebuy-context'},[
       glyph('orders'),
       h('span','Từ đơn'),
       h('b',{title:o.id},shortCode),
       o.createdAt?h('span',{class:'rebuy-context-date'},'· '+orderDate.format(new Date(o.createdAt))):null,
      ]),
      !sealed.value&&available.length?h('button',{type:'button',class:'rebuy-select-all',disabled:sending.value,onClick:()=>toggleAllRebuy(available)},
       allPicked?'Bỏ chọn tất cả':'Chọn tất cả ('+available.length+')'):null,
     ]),
     sealed.value?h('div',{class:'rebuy-finish content-card stack'},[
      h('div',{class:'rebuy-finish-head'},[h('span',{class:'rebuy-finish-icon','aria-hidden':'true'},glyph('tick')),h('h3','Kết quả mua lại')]),
      h('p',{class:'rebuy-result message',role:'status',tabindex:-1},result.value),
     ]):[
      result.value?h('p',{class:'rebuy-result message',role:'status',tabindex:-1},result.value):null,
      plan.conflicts.length?h('p',{class:'rebuy-warning',role:'status'},'Không đủ tồn chung cho '+plan.conflicts.join(', ')+'. Bỏ chọn một món hoặc kiểm tra giỏ.'):null,
      ...groups.filter(([,items])=>items.length).map(([heading,items,copy])=>h('section',{class:'rebuy-section',key:heading},[
       h('div',{class:'rebuy-section-head'},[
        h('div',[h('h3',heading),h('p',copy)]),
        h('span',{class:'rebuy-section-count'},items.length+' mục'),
       ]),
       h('ul',{class:'rebuy-lines'},items.map(productRow)),
      ])),
      !plan.lines.length?emptyState('orders','Không có món để mua lại','Đơn này chưa có sản phẩm khả dụng để đặt lại.'):null,
     ],
    ])
   }
   function RebuyFooter(){
    const plan=getPlan()
    if(!plan)return null
    const qty=plan.chosen.reduce((sum,r)=>sum+r.quantity,0)
    return h('aside',{class:'rebuy-summary','aria-label':'Tóm tắt mua lại'},[
     h('div',{class:'rebuy-destination',id:'rebuy-destination'},[
      h('span',{class:'rebuy-dest-label'},[glyph('bag'),h('small','Thêm vào')]),
      h('b','Giỏ cá nhân'),
     ]),
     sealed.value?button('Xem giỏ cá nhân',cart,'main'):[
      plan.chosen.length?h('ul',{class:'rebuy-picked-list','aria-label':'Mục đã chọn'},plan.chosen.map(r=>h('li',{key:r.key},[
       h('span',r.quantity+' × '+r.name),
       h('b',money(r.quantity*(r.price??0))),
      ]))):h('p',{class:'rebuy-empty-hint'},'Tích chọn món hoặc combo ở danh sách bên cạnh để tính tạm tính và thêm vào giỏ.'),
      h('div',{class:'rebuy-total','aria-live':'polite'},[
       h('span',{class:'rebuy-total-qty'},qty?'Đã chọn '+qty+' phần':'Chưa chọn món'),
       h('span',{class:'rebuy-total-amount'},[h('small','Tạm tính'),h('strong',money(plan.subtotal))]),
      ]),
      button(sending.value?'Đang thêm…':'Thêm món đã chọn',()=>confirmRebuy(plan),'main',{disabled:sending.value||!qty||!!plan.conflicts.length,'aria-describedby':'rebuy-destination'}),
      h('p',{class:'rebuy-note'},'Giá & tồn kho hiện tại · Mã giảm giá chọn lại ở bước Thanh toán'),
     ],
    ])
   }
   function DetailBody(){
    return stack([orderBody(order.value),result.value?h('p',{class:'rebuy-result',role:'status'},result.value):null])
   }
   function DetailFooter(){
    return created||!(o.items?.length||o.combos?.length)?action('orders','Đơn của tôi','main'):
     button(loading.value?'Đang kiểm tra…':'Mua lại',reviewAgain,'main',{disabled:loading.value,'data-rebuy-open':''})
   }
   function drawDetail(returning=false){
    customerPage('orders',created?'Đã tạo đơn hàng':'Chi tiết đơn',h(DetailBody),h(DetailFooter),'orders',
     {...orderOptions,...(returning?{focus:'[data-rebuy-open]'}:{})})
   }
   if(openRebuy){
    // Mount the detail before validating stock, including after a reload of the review URL.
    drawDetail()
    void nextTick(reviewAgain)
   }else drawDetail()
   startOrderWatch(current,async alive=>{
    const orders=await api.account(exactOrderPath('id',o.id))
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
 async function orders(orderId,initialFilter='all',rebuy=false){
  return requireUser(()=>sequence('orders',async current=>{
   const owner=api.token()
   try{
    const receipt=orderId?null:pendingReceipt()
    const exact=orderId?exactOrderPath('id',orderId):receipt?exactOrderPath('checkoutKey',receipt):null
    const [matches]=await Promise.all([exact?api.account(exact):Promise.resolve([]),restoreShopping()])
    if(!current()||api.token()!==owner)return
    const recovered=receipt?matches.find(row=>row.checkoutKey===receipt):null
    if(recovered){
     await refreshCount()
     if(!current())return
     rememberReceipt(null);pending=null;draft={};codeVoucherReset();personalReviewNotice=''
     return showOrder(recovered,true)
    }
    if(typeof orderId==='string'&&orderId){
     const selected=matches.find(x=>x.id===orderId)
     if(selected)return showOrder(selected,false,rebuy)
     return customerPage('orders','Không tìm thấy đơn',emptyState('orders','Đơn không có trong tài khoản này','Về danh sách để chọn đơn khác.'),action('orders','Về danh sách đơn','main'),'orders',{layer:'order',hash:'don-hang/'+esc(orderId)})
    }
    const token=api.token()
    if(orderFilterOwner!==token){orderFilterOwner=token;orderFilters=null}
    if(initialFilter==='active'&&orderFilters?.filter!=='active')orderFilters=null
    orderFilters??=defaultOrderHistoryFilters(initialFilter)
    const listOptions=history.state?.dopPanel?.layer==='account'||history.state?.dopPanel?.parent==='account'?{localBack:()=>history.back(),localBackLabel:'Về tài khoản'}:{}
    const items=shallowRef([]),total=ref(0),allCount=ref(0),activeCount=ref(0),loading=ref(true),failed=ref(false),resolvedPage=ref(orderFilters.page)
    const shared=shallowRef(shoppingSnapshot.value?.isMember&&!shoppingSnapshot.value.isOwner&&!isGroupFinished(shoppingSnapshot.value)?shoppingSnapshot.value:null)
    const watched=()=>[...new Set([
     shared.value&&!isGroupFinished(shared.value)?shared.value.id:null,
     ...items.value.filter(o=>ongoingOrder(o.status)).map(o=>o.groupOrder?.id),
    ].filter(Boolean))]
    const alive=()=>current()&&api.token()===owner
    let generation=0,timer,watcher
    const fetchPage=async(filters,request)=>{
     let data=await api.account(orderHistoryPath(filters))
     const page=Math.max(1,Math.min(filters.page,Math.ceil(data.total/ORDER_HISTORY_SIZE)))
     if(page!==filters.page&&alive()&&request===generation){
      filters={...filters,page};data=await api.account(orderHistoryPath(filters))
     }
     if(alive()&&request===generation){
      items.value=data.items;total.value=data.total;allCount.value=data.counts.all;activeCount.value=data.activeCount
      orderFilters=filters;loading.value=false;failed.value=false;resolvedPage.value=filters.page
      watcher?.setGroups(watched())
     }
    }
    const load=(filters,delay=0)=>{
     clearTimeout(timer);orderFilters=filters;loading.value=true;failed.value=false
     const request=++generation
     timer=setTimeout(()=>{if(!alive())return;void fetchPage(filters,request).catch(e=>{
      if(!alive()||request!==generation)return
      if(e.status===401){api.expire(owner);void orders();return}
      loading.value=false;failed.value=true
     })},delay)
    }
    const changeFilters=value=>{
     if(JSON.stringify(orderFilters)===JSON.stringify(value))return
     load(value,value.search!==orderFilters.search?250:0)
    }
    const Body=()=>stack([
     shared.value?sharedGroupRow(shared.value):null,
     h(OrderHistory,{orders:items.value,total:total.value,allCount:allCount.value,activeCount:activeCount.value,loading:loading.value,failed:failed.value,resolvedPage:resolvedPage.value,initialFilter,previous:orderFilters,onFilter:changeFilters,onRetry:()=>load(orderFilters),onOpen:showOrder,onRebuy:order=>showOrder(order,false,true),onCopy:id=>copy(id)}),
     !loading.value&&!failed.value&&!allCount.value?action('browse','Xem sản phẩm','light'):null,
    ])
    customerPage('orders','Đơn của tôi',h(Body),null,'',{...listOptions,hash:'don-hang'+(initialFilter==='active'?'?trang-thai=dang-xu-ly':'')})
    load(orderFilters)
    watcher=startOrderWatch(current,async stillAlive=>{
     const request=generation
     const [nextShared]=await Promise.all([refreshSharedGroup(shared.value,stillAlive),!loading.value&&!failed.value?fetchPage({...orderFilters},request):null])
     if(stillAlive())shared.value=nextShared
     return watched()
    });watcher.setGroups(watched())
   }catch(e){if(current()&&api.token()===owner){
    if(e.status===401){api.expire(owner);return orders(orderId,initialFilter,rebuy)}
    customerPage('orders',orderId?'Chi tiết đơn':'Đơn của tôi',notice(e,()=>orders(orderId,initialFilter,rebuy)),null,orderId?'orders':'account-back',orderId?{layer:'order',hash:'don-hang/'+esc(orderId)}:{})
   }}
  }),typeof orderId==='string'&&/^[A-Za-z0-9_-]+$/.test(orderId)?'don-hang/'+orderId+(rebuy?'/mua-lai':''):initialFilter==='active'?'don-hang?active':'don-hang')
 }
 const vouchers=()=>go('shop',5)
 function useVoucher(offer){
  if(pending)return notify('Vui lòng kiểm tra kết quả lần đặt trước.')
  if(voucherExpired(offer)||offer.status!=='available')return notify('Mã không còn khả dụng.')
  if(checkoutScope&&checkoutScope!=='personal'){codeVoucherReset();draft={}}
  checkoutScope='personal'
  if(offer.partnerStoreId){
   sellerCodes.value={...sellerCodes.value,[offer.partnerStoreId]:offer.code}
   discardSellerEdit()
  }else{code=offer.code;voucherMode='manual'}
  void cart()
 }
 async function writeSaved(offer,remove){
  const owner=api.token()
  await api.writeSaved(offer,remove)
  if(!remove||pending||owner!==api.token()||checkoutScope!=='personal')return
  const id=offer.partnerStoreId
  if(id&&sellerCodes.value[id]===offer.code){
   const next={...sellerCodes.value}
   delete next[id]
   sellerCodes.value=next;discardSellerEdit();quote=null
  }else if(!id&&code===offer.code){code='';voucherMode='none';quote=null}
 }
 function voucherPage(){
  return h(VoucherPage,{
   load:api.voucherCatalog,
   signIn:()=>requireUser(vouchers),
   toggle:async(offer,had)=>{
    if(!api.token()){
     requireUser(async()=>{try{await writeSaved(offer,had);await vouchers()}catch(e){fail(e)}})
     return false
    }
    await writeSaved(offer,had)
    return true
   },
   use:useVoucher,
   wallet:()=>account('wallet'),
   prepaid:()=>prepaid(),
   browseOffers:()=>go('shop',2),
  })
 }
 function prepaid({claim=false,code:initialCode=null,selection,focus=null}={}){
  const giftCode=parsePrepaidCode(initialCode)??(claim?readPrepaidResume()?.code:null)
  // Native hash keeps a shareable route, never the secret once the panel opens.
  return sequence('prepaid',async current=>{
   const owner=api.token()
   const alive=()=>current()&&api.token()===owner
   const authenticatePrepaid=(mode,code,pick)=>{
    if(!alive())return
    const draft=claim?{claim:true,code}:{selection:pick,...(focus?{focus}:{})}
    savePrepaidResume(draft)
    afterLogin=()=>prepaid(draft)
    return go(mode)
   }
   return render(claim?'Nhận thẻ':'Thẻ trả trước',h(PrepaidPage,{
    key:view,authenticated:!!owner,sessionIdentity:api.token,claimPage:claim,initialCode:giftCode,selection,focus,
    loadPlans:api.prepaidPlans,loadWallet:api.prepaidWallet,previewClaim:api.prepaidClaimPreview,
    manageGift:api.manageGift,buy:api.prepaidBuy,claim:api.prepaidClaim,makeId,copy,
    onLogin:authenticatePrepaid,
    onOpenClaim:()=>prepaid({claim:true}),
    onOpenWallet:()=>account('wallet'),
    onOpenShop:()=>prepaid(),
    onOpenOrder:id=>orders(id),
    onClaimResolved:()=>savePrepaidResume(null),
    onClaimDone:()=>{savePrepaidResume(null);if(alive()){void prepaid();notify('Đã nhận thẻ vào tài khoản.')}}
   }),null,'prepaid-back',{layer:'prepaid',hash:claim?'nhan-the':'the-tra-truoc'+(focus?.purchaseId?'?purchase='+focus.purchaseId:focus?.cardId?'?card='+focus.cardId:'')})
  })
 }
 async function account(tab='overview',linkedId=null){
  if(!customerSections.some(section=>section.id===tab&&section.id!=='orders'))tab='overview'
  const linked=tab==='seller'?sellerOrderLinkId(linkedId):null
  const focus=tab==='wallet'&&linkedId?walletFocusFromSearch('partnerVoucher='+linkedId):null
  const accountHash=customerSections.find(row=>row.id===tab)?.slug+(linked?'?order='+linked:focus?'?partnerVoucher='+focus:'')
  return requireUser(()=>sequence('account',async current=>{

   const owner=api.token(),alive=()=>current()&&api.token()===owner,removing=new Set()
   if(tab==='payments')return customerPage(tab,'Phương thức thanh toán',h('section',{class:'content-card customer-payment-card'},[
    h('span',{class:'customer-payment-icon','aria-hidden':'true'},[glyph('bag')]),
    h('div',{class:'customer-payment-body'},[
     h('div',{class:'customer-payment-head'},[h('h3','Thanh toán khi nhận hàng (COD)')]),
     h('p','Không cần lưu thông tin thẻ.'),
    ]),
   ]))
   if(tab==='seller')return customerPage(tab,'Gian hàng của tôi',h(SellerConsole,{
    key:linked?view:undefined,registerLeave:registerSellerLeave,request:api.sellerRequest,apiBase:api.sellerBase,linkedOrder:linked,
    onExpired:()=>account('seller',linked),
   }),null,'account-back',{hash:accountHash})
   if(tab==='notifications')return customerPage(tab,'Cài đặt thông báo',h(NotificationPreferences,{commerce:api}))
   const page=(title,body,foot=null,back='account-back')=>customerPage(tab,title,body,foot,back,{hash:accountHash})
   try{
    const profile=await api.account('/profile')
    if(!alive())return
    if(tab==='profile'){
     const saving=ref(false),failure=ref('')
     const Body=()=>h('section',{class:'content-card stack'},[
      h('p',{class:'customer-identity-badge'},[h('span','Email đăng nhập'),h('strong',profile.email)]),
      validated('live-profile',[nameField,{...phoneField,required:false}],async values=>{
       if(saving.value||!current()||api.token()!==owner)return
       failure.value='';saving.value=true
       try{
        await api.account('/profile','PATCH',{name:values.name,phone:values.phone||null})
        if(current()){await account('profile');notify('Đã lưu thông tin cá nhân.')}
       }catch(e){if(current())failure.value=errorText(e)}finally{saving.value=false}
      },{initialValues:profile},[submitAction('live-profile',saving.value?'Đang lưu…':'Lưu thay đổi',saving.value)]),
      failure.value?message(failure.value,'attention'):null,
     ])
     return page('Thông tin cá nhân',h(Body))
    }
    if(tab==='addresses'){
     const addresses=await api.account('/addresses');if(!current())return
     const list=shallowRef(addresses),editing=shallowRef(null),busyAddress=ref(false),deleteTarget=shallowRef(null),failure=ref('')
     const focusAddress=async id=>{
      await nextTick()
      if(current())document.getElementById(id?'address-edit-'+id:'address-add')?.focus()
     }
     const edit=async a=>{
      editing.value=a??{};deleteTarget.value=null;failure.value=''
      await nextTick()
      if(current())document.getElementById('live-address-recipient')?.focus()
     }
     const closeEdit=()=>{
      const id=editing.value?.id
      editing.value=null;failure.value=''
      return focusAddress(id)
     }
     const refresh=async()=>{const next=await api.account('/addresses');if(current()&&api.token()===owner)list.value=next}
     const remove=async a=>{
      if(busyAddress.value||!current()||api.token()!==owner)return
      busyAddress.value=true;failure.value=''
      try{await api.account('/addresses/'+esc(a.id),'DELETE');await refresh();if(current()){deleteTarget.value=null;notify('Đã xóa địa chỉ.')}}
      catch(e){if(current())failure.value=errorText(e)}finally{busyAddress.value=false}
      if(!deleteTarget.value)void focusAddress()
     }
     const addAddress=()=>button('Thêm địa chỉ',()=>edit(),'main',{id:'address-add',disabled:busyAddress.value})
     const AddressForm=()=>stack([
      h('h3',editing.value.id?'Sửa địa chỉ':'Thêm địa chỉ mới'),
      validated('live-address',addressFields,async values=>{
       if(busyAddress.value||!current()||api.token()!==owner)return
       failure.value='';busyAddress.value=true
       const id=editing.value?.id
       try{
        await api.account('/addresses'+(id?'/'+esc(id):''),id?'PATCH':'POST',values)
        if(current()){await refresh();if(current()){editing.value=null;notify('Đã lưu địa chỉ.')}}
       }catch(e){if(current())failure.value=errorText(e)}finally{busyAddress.value=false}
       if(!editing.value)void focusAddress(id)
      },{initialValues:{recipient:profile.name,phone:profile.phone,...editing.value},key:editing.value.id??'new'},
      [h('div',{class:'customer-actions'},[
       submitAction('live-address',busyAddress.value?'Đang lưu…':'Lưu địa chỉ',busyAddress.value),
       button('Hủy',closeEdit,'light',{disabled:busyAddress.value}),
      ])]),
      failure.value?message(failure.value,'attention'):null,
     ])
     const Body=()=>stack([
      editing.value&&!editing.value.id?h('section',{class:'content-card'},[AddressForm()]):
       editing.value?null:list.value.length?h('div',{class:'customer-address-toolbar'},[addAddress()]):
        emptyState('home-icon','Chưa lưu địa chỉ','Thêm địa chỉ để chọn nhanh khi đặt hàng.',[addAddress()]),
      ...list.value.map(a=>h('div',{class:'content-card stack customer-address-card',key:a.id,'data-address-id':a.id},editing.value?.id===a.id?[AddressForm()]:[
       h('div',{class:'customer-address-view'},[
        h('div',{class:'line-text'},[h('div',{class:'customer-address-head'},[h('b',a.recipient),h('small',{class:'customer-address-phone'},a.phone)]),h('small',{class:'customer-address-line'},a.address)]),
        deleteTarget.value?.id===a.id?null:h('div',{class:'customer-actions'},[button('Sửa',()=>edit(a),'light',{id:'address-edit-'+a.id,disabled:busyAddress.value}),
         button('Xóa',()=>{deleteTarget.value=a;editing.value=null;failure.value=''},'light',{disabled:busyAddress.value})]),
       ]),
       deleteTarget.value?.id===a.id?h('div',{class:'customer-address-confirm'},[h('p','Xóa địa chỉ này khỏi sổ địa chỉ?'),
        failure.value?message(failure.value,'attention'):null,
        h('div',{class:'customer-actions'},[
        button('Giữ địa chỉ',()=>{deleteTarget.value=null;failure.value='';void focusAddress(a.id)},'light',{disabled:busyAddress.value}),
        button('Xác nhận xóa',()=>remove(a),'main',{disabled:busyAddress.value}),
        ])]):null,
      ])),
     ])
     return page('Sổ địa chỉ',h(Body))
    }
    if(tab==='wallet'){
     const snapshot=await api.voucherCatalog()
     if(!alive())return
     const walletRows=ref(snapshot.offers.filter(o=>o.saved||o.ownUses>0))
     if(!walletRows.value.length&&!snapshot.partnerError)return page('Ví voucher',stack([button('Thẻ trả trước',()=>prepaid()),
      emptyState('bag','Chưa có mã đã lưu','Lưu mã từ mục Voucher.',[button('Xem voucher',vouchers,'main')])]))
     const unverified=snapshot.partnerError||walletRows.value.some(o=>!Object.hasOwn(voucherStatusLabel,o.status))
     if(focus)void nextTick(()=>{
      if(!alive())return
      const card=document.getElementById('partner-voucher-'+focus)
      card?.focus({preventScroll:true})
      card?.scrollIntoView({block:'center'})
     })
     return page('Ví voucher',stack([
      button('Thẻ trả trước',()=>prepaid()),
      unverified?h('div',{class:'customer-wallet-notice'},[
       h('p',{role:'status'},'Không kiểm tra được một số mã.'),
       button('Thử lại',()=>{if(alive())void account('wallet',focus)},'light'),
      ]):null,
      h({setup(){
       onBeforeUnmount(watchVoucherExpiry(walletRows.value,o=>{o.status='expired'}))
       const status=ref('all'),issuer=ref('all')
       function category(o){
        if(o.status==='used'||(!o.saved&&o.ownUses>0))return 'used'
        return !voucherExpired(o)&&o.status==='available'?'available':'expired'
       }
       const filter=(label,model,choices)=>h('select',{
        'aria-label':label,value:model.value,onChange:e=>{model.value=e.target.value},
        class:'customer-wallet-filter',
       },Object.entries(choices).map(([value,text])=>h('option',{value},text)))
       return ()=>{
        const rows=walletRows.value.filter(o=>
         (issuer.value==='all'||issuer.value===(o.partnerStoreId?'partner':'dop'))&&
         (status.value==='all'||status.value===category(o)))
        return stack([
         filter('Trạng thái voucher',status,{all:'Tất cả trạng thái',available:'Khả dụng',used:'Đã dùng',expired:'Hết hiệu lực'}),
         filter('Bên phát hành',issuer,{all:'Tất cả bên phát hành',dop:'DOP Mart',partner:'Gian hàng liên kết'}),
         !rows.length?h('p',{role:'status'},'Không có voucher phù hợp.'):
         h('ul',{class:'account-list customer-wallet-list'},rows.map(offer=>{
       const key=voucherKey(offer),label=voucherLabel(offer)
       const expired=voucherExpired(offer)
       const available=offer.saved&&!expired&&offer.status==='available', useText=available?voucherUseLabel(offer):null
       const availability=expired?'Hết hạn':Object.hasOwn(voucherStatusLabel,offer.status)?voucherStatusLabel[offer.status]:'Chưa xác minh'
       const knownValue=offer?.value!=null&&['percent','fixed'].includes(offer.kind)
       return h('li',{class:'account-row customer-wallet-card',key,tabindex:-1,id:offer.partnerStoreId?'partner-voucher-'+offer.id:undefined},[
        h('span',{class:'customer-wallet-badge','data-kind':offer?.kind==='fixed'?'amount':'percent'},knownValue?[
         h('small',offer.kind==='percent'?'Giảm %':'Giảm tiền'),h('strong',offer.kind==='percent'?offer.value+'%':money(offer.value)),
        ]:[glyph('ticket')]),
        h('div',{class:'customer-wallet-info'},[
         h('div',{class:'customer-wallet-title'},[h('b',offer.code),h('small',{class:'customer-wallet-status','data-ready':available},availability)]),
         h('div',{class:'customer-wallet-meta'},[h('span',offer.issuerName||'DOP Mart'),offer.minimum?h('span','Món nguyên giá từ '+money(offer.minimum)):null,
          offer?.ownUses>0?h('span','Đã dùng '+offer.ownUses+' lần'):null]),
        ]),
        h('div',{class:'account-actions'},[
         useText?button(useText,()=>{if(alive())useVoucher(offer)},'main',{'aria-label':useText+' '+label}):null,
         offer.saved?button('Bỏ lưu',async()=>{
          if(!alive()||removing.has(key))return
          removing.add(key)
          try{
           await writeSaved(offer,true)
           if(alive())await account('wallet')
          }catch(e){if(alive())fail(e)}finally{removing.delete(key)}
         },'light',{icon:'bookmark',class:'customer-wallet-remove',title:'Bỏ lưu '+label,'aria-label':'Bỏ lưu '+label}):null,
        ]),
       ])
      }))
        ])
       }
      }}),
     ]),button('Xem voucher',vouchers))
    }
    if(tab==='wishlist'){
     const rows=await api.wishlist();if(!alive())return
     const mapped=rows.map(row=>{
      const key=wishlistItemId(row.productId)
      const item=key===undefined?undefined:itemFor(key)
      return {id:row.productId,item:key??null,name:item?.name??label(row),
       brand:item?.brand,unit:item?.unit,price:item?.price??null,unitKey:item?.unitKey,multiplier:item?.multiplier,
       available:Boolean((item?.available??0)>0&&item?.partnerStore?.isOpenNow!==false&&!item?.unitKey?.startsWith('legacy-'))}
     })
     const favorites=shallowRef(mapped)
     const basket=shoppingForGroup()?shopping?.code:null,epoch=shoppingEpoch
     const valid=()=>current()&&api.token()===owner&&shoppingEpoch===epoch&&(shoppingForGroup()?shopping?.code:null)===basket
     const remove=async id=>{
      if(!current()||api.token()!==owner)throw Error('Phiên đã thay đổi.')
      await api.removeFavorite(id,owner)
      if(!alive())throw Error('Phiên đã thay đổi.')
      favorites.value=favorites.value.filter(row=>row.id!==id)
     }
     const add=async ids=>{
      const done=[]
      for(const id of ids){
       if(!valid())break
       const row=favorites.value.find(row=>row.id===id&&row.available)
       if(!row||row.item===null||!knownItem(String(row.item)))continue
       const item=itemFor(row.item)
       // A refreshed catalog must not silently substitute a different pack or price.
       if(item.sourceId!==id||wishlistItemId(id)!==row.item||item.unitKey!==row.unitKey||
         item.multiplier!==row.multiplier||item.unit!==row.unit||item.price!==row.price||
         (item.available??0)<1||item.partnerStore?.isOpenNow===false)continue
       if(basket){
        const result=await addToGroupBasket(item,1)
        if(result.ok)done.push(id)
       }else{
        try{await api.add(item,1,owner);recheckCartLine(item);done.push(id)}
        catch(e){if(![400,404,409].includes(e?.status))break}
       }
      }
      if(done.length)await refreshCount()
      return done
     }
     const Body=()=>h(WishlistPanel,{items:favorites.value,basket:basket?'giỏ nhóm':'giỏ cá nhân',add,remove})
     return page('Yêu thích',h(Body))
    }
    const viewed=shallowRef(readRecentViews(sessionStorage)),recentOrders=shallowRef([]),discover=shallowRef(null)
    const productRows=entries=>entries.map(([key,item])=>h('div',{class:'row customer-product-row',key},[
     h(ItemPhoto,{item:key}),h('span',{class:'line-text'},[h('b',item.name),h('small',item.unit)]),
     action(item.parts?'combo-detail':'detail','Xem món','light',{'data-id':key}),
    ]))
    const Recent=()=>{const list=viewed.value.map(id=>findEntry(id)).filter(Boolean).slice(0,4)
     return list.length?h('section',{class:'stack customer-discovery-card','aria-label':'Đã xem gần đây'},[
      h('div',{class:'customer-discovery-head'},[h('h3','Đã xem gần đây'),button('Xóa lịch sử xem',()=>{clearRecentViews(sessionStorage);viewed.value=[]})]),...productRows(list),
     ]):null}
    const orderState=ref('loading'),addressCount=ref(null),voucherCount=ref(null),activeOrder=shallowRef(null),deliveredOrder=shallowRef(null),activeOrderCount=ref(null)
    const loadOverviewOrders=async()=>{
     orderState.value='loading'
     try{
      const [recent,active,delivered]=await Promise.all([api.account(orderHistoryPath(defaultOrderHistoryFilters(),3)),api.account(orderHistoryPath(defaultOrderHistoryFilters('active'),1,false)),api.account(orderHistoryPath(defaultOrderHistoryFilters('delivered'),1,false))])
      if(current()&&api.token()===owner){recentOrders.value=recent.items;activeOrder.value=active[0]??null;deliveredOrder.value=delivered[0]??null;activeOrderCount.value=recent.activeCount;orderState.value='ready'}
     }
     catch{if(current())orderState.value='error'}
    }
    const OverviewOrders=()=>{
     const active=activeOrder.value
     const delivered=deliveredOrder.value
     const stats=[
      ['Đơn đang xử lý',orderState.value==='ready'?activeOrderCount.value:null,()=>orders(undefined,'active')],
      ['Món yêu thích',discover.value?.wishlist.length,()=>account('wishlist')],
      ['Địa chỉ đã lưu',addressCount.value,()=>account('addresses')],['Mã đã lưu',voucherCount.value,()=>account('wallet')],
     ]
     return h('div',{class:'stack customer-overview-orders'},[
      active?h('section',{class:'content-card stack customer-feature'},[h('div',{class:'customer-feature-head'},[h('h3','Đơn đang xử lý'),h('span',{class:'customer-order-state','data-status-key':normalizeOrderStatus(active.status).key},stateLabel(active.status))]),orderTracking(active.status),
       button('Theo dõi đơn',()=>showOrder(active),'main')]):null,
      h('section',{class:'customer-stats','aria-label':'Tóm tắt tài khoản'},stats.map(([label,count,run])=>
       h('button',{type:'button',class:'customer-stat',onClick:run},[h('b',count??'—'),h('span',label)]))),
      delivered?h('section',{class:'content-card stack'},[h('h3','Mua lại món quen'),h('p','Theo giá và tồn kho hiện tại.'),
       button('Chọn món mua lại',()=>showOrder(delivered,false,true),active?'light':'main')]):null,
      h('section',{class:'content-card stack customer-overview-recent','aria-label':'Đơn gần đây'},[
       h('h3','Đơn gần đây'),
       orderState.value==='loading'?h('p',{role:'status'},'Đang tải đơn hàng…'):null,
       orderState.value==='error'?stack([message('Chưa tải được đơn hàng.','attention'),button('Thử lại',loadOverviewOrders)]):null,
       orderState.value==='ready'&&!recentOrders.value.length?h('p','Chưa có đơn hàng nào.'):null,
       ...recentOrders.value.slice(0,3).map(order=>h('button',{class:'history-row',type:'button',key:order.id,onClick:()=>showOrder(order)},[
        h('span',[h('b',stateLabel(order.status)),h('small',orderDate.format(new Date(order.createdAt))+' · #'+order.id.slice(-6).toUpperCase())]),h('b',money(order.total)),
       ])),
       button('Xem tất cả đơn hàng',()=>orders()),
      ]),
     ])
    }
    const ForYou=()=>{
     if(!discover.value)return null
     const pairs=candidates().filter(([,p])=>p.sourceId&&!p.baseId&&!p.parts&&p.available>0)
     const catalogRows=pairs.map(([key,p])=>({id:p.sourceId,name:p.name,category:String(p.cat),price:p.price,oldPrice:p.originalPrice,
      inventory:{quantity:p.available},isFeatured:liveFeatured.includes(Number(key)),isNew:liveNew.includes(Number(key))}))
     const {wishlist,cart}=discover.value
     const picked=recommendations(catalogRows,{mode:'personal',viewed:viewed.value,wishlist,cart,limit:4})
      .map(row=>pairs.find(([,item])=>item.sourceId===row.id)).filter(Boolean)
     return picked.length?h('section',{class:'stack customer-discovery-card','aria-label':'Có thể bạn thích'},[h('h3','Có thể bạn thích'),...productRows(picked)]):null
    }
    page('Tài khoản',stack([
     h('header',{class:'customer-greeting'},[h('span',{class:'customer-avatar','aria-hidden':'true'},[glyph('person')]),h('div',{class:'customer-greeting-copy'},[h('h3','Xin chào, '+(profile.name||profile.email))])]),
     h(OverviewOrders),h(Recent),h(ForYou),h('div',{class:'customer-actions customer-account-end'},[action('browse','Xem sản phẩm','light'),button('Đăng xuất',logout,'light',{class:'customer-logout-btn'})]),
    ]),null,'menu')
    void loadOverviewOrders()
    void api.account('/addresses').then(rows=>{if(current()&&api.token()===owner)addressCount.value=rows.length}).catch(()=>{})
    void api.voucherCatalog().then(snapshot=>{if(alive()&&!snapshot.partnerError)voucherCount.value=snapshot.offers.filter(o=>o.saved).length}).catch(()=>{})
    void Promise.all([api.account('/wishlist'),api.cartRows()]).then(([savedWish,cartRows])=>{
     if(current()&&api.token()===owner&&Array.isArray(savedWish)&&Array.isArray(cartRows)){
      discover.value={wishlist:savedWish.map(row=>row.productId),cart:cartRows.map(row=>({id:row.productId,qty:row.quantity}))}
     }
    }).catch(()=>{})
   }catch(e){if(current()){
    if(e.status===401&&api.token()===owner){api.expire(owner);return account(tab,linkedId)}
    customerPage(tab,customerSections.find(row=>row.id===tab).title,notice(e,()=>account(tab,linkedId)),null,'account-back',{hash:accountHash})
   }}
  }),accountHash)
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
 const beginGroup=({historyOnly=false}={})=>go('group',historyOnly?1:0)
 const groupCard=(title,body)=>h('section',{class:'content-card v43-group-hub-card'},[h('h2',title),...body])
 const joinCard=()=>groupCard('Tham gia bằng mã mời',[joinByCode()])
 function groupPage(historyOnly=false){
  const title=historyOnly?'Lịch sử đơn nhóm':'Đặt hàng nhóm'
  const Page={setup(){
   const history=shallowRef([]), room=shallowRef(null), form=ref(false)
   const error=ref(''), loaded=ref(false)
   let mounted=true,watch=null, ticket=0
   onBeforeUnmount(()=>{mounted=false;ticket++;watch?.stop()})
   async function load(){
    const session=api.token(), request=++ticket
    const alive=()=>mounted&&ticket===request&&session===api.token()
    watch?.stop();watch=null;error.value=''
    if(!session){loaded.value=true;return}
    try{
     await restoreShopping()
     const initial=await api.account('/group-orders')
     if(!alive())return
     history.value=initial
     room.value=shoppingSnapshot.value?.isMember&&!isGroupFinished(shoppingSnapshot.value)?shoppingSnapshot.value:null
     const watched=()=>[...new Set([
      room.value&&!isGroupFinished(room.value)?room.value.id:null,
      ...history.value.filter(g=>ongoingOrder(g.order?.status)).map(g=>g.id),
     ].filter(Boolean))]
     watch=watchOrderUpdates({alive,stream:api.groupEvents,refresh:async()=>{
      const [next,nextRoom]=await Promise.all([api.account('/group-orders'),refreshSharedGroup(room.value,alive)])
      if(alive()){history.value=next;room.value=nextRoom;watch?.setGroups(watched())}
     }})
     watch.setGroups(watched())
    }catch(e){if(alive())error.value=errorText(e)}
    finally{if(alive())loaded.value=true}
   }
   onMounted(load)
   const historyCards=()=>history.value.length?groupHistoryRows(history.value,undefined,false):
    [emptyState('orders','Chưa có đơn nhóm','Đơn do bạn đặt sẽ xuất hiện ở đây.',[button('Đặt hàng nhóm',()=>beginGroup(),'main')])]
   const content=()=>{
    if(error.value)return [h('section',{class:'content-card'},[message(error.value),button('Thử lại',load,'main')])]
    if(historyOnly){
     if(!api.token())return [h('section',{class:'content-card'},[emptyState('lock','Đăng nhập để xem lịch sử','Chỉ người đặt đơn mới xem được lịch sử đơn nhóm.',[button('Đăng nhập',()=>requireUser(()=>beginGroup({historyOnly:true})),'main')])])]
     return [h('section',{class:'content-card v43-group-hub-card'},loaded.value?historyCards():[message('Đang tải lịch sử…')])]
    }
    const g=room.value, recent=groupHistoryRows(history.value,g?.id,false)
    return [
     h('div',{class:'v43-hub-split'},[
      g&&!isGroupFinished(g)&&!form.value?groupCard('Nhóm đang hoạt động',[
       sharedGroupRow(g),
       canEditGroup(g)?h('div',{class:'v43-hub-actions'},[button('Tiếp tục mua nhóm',()=>resumeShopping(g),'main'),button('Mua cá nhân',cart)]):null,
       h('div',{class:'v43-hub-actions'},[button('Tạo nhóm mới',()=>{form.value=true})]),
      ]):createGroupForm(),
      joinCard(),
     ]),
     recent.length?groupCard('Nhóm gần đây',recent):null,
    ]
   }
   return ()=>h(SectionHubPage,{
    title,standalone:true,active:historyOnly?'history':'start',items:groupSections,navigationLabel:'Đặt hàng nhóm',
    onNavigate:id=>beginGroup({historyOnly:id==='history'}),
   },content)
  }}
  return h(Page)
 }
 const groupHistoryRows=(list,exclude,heading=true)=>list.filter(x=>x.id!==exclude).length?[heading?h('h3','Lịch sử đơn nhóm'):null,...list
  .filter(x=>x.id!==exclude).map(x=>h('button',{class:'history-row',type:'button',onClick:()=>openGroup(x.inviteCode)},[h('b',x.name),h('span',{'aria-live':'polite'},stateLabel(x.order?.status)),h('strong',money(x.order?.total??0))]))]:[]
 function joinByCode(){
  const JoinInviteForm={setup(){
   const typed=shallowRef('')
   const ready=computed(()=>Boolean(parseGroupInvite(typed.value)))
   return()=>h('div',{onInput:e=>{if(e.target?.name==='invite')typed.value=e.target.value}},[
    validated('v43-group-invite-form',[{name:'invite',label:'Link hoặc mã mời',required:true,maxLength:500,
     rules:[value=>parseGroupInvite(value)?undefined:'Mã hoặc link chưa đúng. Hãy dán lại lời mời.']}],values=>{
     const invite=parseGroupInvite(values.invite)
     if(invite)void openGroup(invite)
    },{},[action(undefined,'Xem nhóm',ready.value?'main':'light',{type:'submit',form:'v43-group-invite-form'})]),
   ])
  }}
  return h(JoinInviteForm)
 }
 const GroupCreateForm={setup(){
  const {name,duration,pendingCreate,create}=useGroupCreateDraft()
  return ()=>groupCard('Tạo nhóm mới',[
   h('p','Mỗi người chọn món, trưởng nhóm đặt chung.'),
   h('p',{class:'help'},pendingCreate.value?'Chưa xác nhận nhóm trước. Bấm Tạo nhóm để kiểm tra lại.':'Món trong giỏ cá nhân sẽ được sao chép vào nhóm.'),
   pendingCreate.value?h('p',{class:'help'},'Tên nhóm: '+pendingCreate.value.name):null,
   validated('live-group-create',[
    ...(!pendingCreate.value?[{name:'name',label:'Tên nhóm / dự án',required:true,requiredMessage:'Vui lòng nhập tên nhóm / dự án.',maxLength:GROUP_NAME_MAX_LENGTH,placeholder:'Ví dụ: Team Marketing',validate:value=>groupNameIssue(value)||undefined}]:[]),
    {name:'durationMinutes',label:'Thời gian mở nhóm',type:'select',
    options:pendingCreate.value?[duration.value]:['15','30','60'],optionLabels:{15:'15 phút',30:'30 phút',60:'60 phút'},required:true}],
    v=>create(pendingCreate.value?.name??v.name,Number(v.durationMinutes)),
    {key:pendingCreate.value?.key??'new',initialValues:{name:name.value,durationMinutes:duration.value}},
    [submitAction('live-group-create','Tạo nhóm',groupCreateBusy.value)]),
  ])
 }}
 function createGroupForm(){return h(GroupCreateForm)}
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
   const owner=api.token()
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
    if(e.status===401){api.expire(owner);publishShortcut();savePendingInvite(code,checkoutStep);return requireUser(()=>openGroup(code,{checkoutStep}))}
    if(e.status===404){
     showGroupRoomPage({code,title:'Không tìm thấy nhóm',
      body:message('Không tìm thấy nhóm. Hãy kiểm tra mã hoặc xin link mời mới.','attention'),
      foot:button('Về đặt hàng nhóm',()=>beginGroup())})
    }else if(checkoutStep){
     showGroupCheckoutPage({title:'Không tải được nhóm',code,step:'receiving',
      body:notice(e,()=>openGroup(code,{checkoutStep:'receiving'})),back:()=>leaveGroupCheckoutPage(code)})
    }else showGroupRoomPage({code,title:'Đặt hàng nhóm',body:notice(e,()=>openGroup(code))})
   }
  }))
 }
 function codeVoucherReset(){code='';voucherMode='auto';quote=null;sellerCodes.value={};discardSellerEdit();offersOpen.value=false}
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
      next.order?.status!==group?.order?.status||settlementSignature(next.order)!==settlementSignature(group?.order)||next.checkoutInProgress!==group?.checkoutInProgress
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
   body:groupFlow([h('section',{class:'stack native-group-task'},[message(stateLabel(g.status==='OPEN'&&!open?'EXPIRED':g.status)),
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
     m.items.length?groupedRowLines(m.items,null,true,false,!g.order):h('p','Chưa chọn món'),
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
   ]):h('div',{class:'group-roster-empty'},[
    h('p','Mời đồng nghiệp để cùng chọn món.'),
    open?button('Sao chép link mời',()=>copy(roomLink(g)),'light',{class:'group-roster-copy'}):null,
   ]),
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
     !terminal&&!g.order&&me?.items.length?groupedRowLines(me.items,editable&&!readyConfirm?(r,n)=>set(r.productId,n,r.quantity,r.unitId):null,true):null,
     open&&!me?.items.length&&!readyConfirm?h('p','Bạn chưa chọn món.'):null,
     groupError?h('p',{role:'alert'},groupError):null,
     open&&me?.readyAt?message('Bạn đã chốt. Đang chờ đồng nghiệp.'):null,
     g.status==='LOCKED'&&!g.isOwner?h('section',{role:'status',class:'stack'},[
      h('h3','Giỏ hàng đã khóa'),h('p',g.checkoutInProgress?'Trưởng nhóm đang đặt hàng.':'Chờ trưởng nhóm đặt hàng.'),
     ]):null,
     g.status==='EXPIRED'?message('Nhóm hết giờ, chưa có đơn. Nhờ trưởng nhóm tạo nhóm mới.'):null,
     g.status==='CANCELLED'?message(g.isOwner?'Bạn đã hủy nhóm. Không có đơn được tạo; giỏ cá nhân vẫn giữ nguyên.':'Trưởng nhóm đã hủy nhóm. Không có đơn được tạo.'):null,
   g.order?.id?h('div',{class:'stack'},[h('h3',terminal?'Đơn nhóm đã kết thúc':'Đã đặt đơn nhóm'),h('p','Mã đơn: '+g.order.id)]):null,
   g.order?h('div',{class:'summary'},[...totals(g.order),pair(orderStatus==='cancelled'?'Giá trị đơn trước khi hủy':partlyCancelled(g.order)?'Tổng lúc đặt':'Tổng thanh toán COD',money(g.order.total),'price-row grand'),
    partlyCancelled(g.order)?pair('Tổng phần đơn không hủy',money(remainingSettlement(g.order))):null,orderStatus==='cancelled'?h('p',{class:'help'},'Không cần thanh toán.'):null]):null,
   g.order?sellerReceiptBreakdown(g.order):null,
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
      button('Tiếp tục mua sắm',()=>shopForGroup(g),'light',{class:'group-shop-more'}),
     ]):null,
     !editable&&!terminal?button('Mua cá nhân',()=>{setShoppingMode('personal');void go('shelf',0)},'light',{class:'group-personal-link'}):null,
     canExit&&!exitConfirm&&!readyConfirm?h('div',{class:'group-exit-row'},[
      button(g.isOwner?'Hủy nhóm':'Rời nhóm',()=>{exitConfirm=true;drawGroup(selectedValue,'.group-exit-confirm h3',true)},'light',{class:'group-exit-link'}),
     ]):null,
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
 return {buyNow,addPair,recheckCartLine,authenticate,authNotice,requireUser,cart,checkout,payment:()=>showPayment(),
  orders,vouchers,voucherPage,prepaid,account,beginGroup,groupPage,openGroup,invalidate,restoreShopping,setShoppingMode,shoppingForGroup,addToGroupBasket,
  groupEntry:async()=>{await cart();document.getElementById('cart-group-order')?.scrollIntoView({block:'start'});document.getElementById('cart-group-duration')?.focus({preventScroll:true})},
  keepGroupCurrent:()=>{if(shortcutSession&&shortcutSession!==api.token())publishShortcut();if(!busy&&!shoppingWatch&&active!=='group'&&active!=='group-checkout'&&shopping&&document.visibilityState==='visible')void restoreShopping()},
  groupBack:()=>group?.inviteCode?openGroup(group.inviteCode):beginGroup()}
}
