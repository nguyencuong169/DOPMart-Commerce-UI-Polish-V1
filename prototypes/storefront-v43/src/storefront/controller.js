import { CUSTOMER_ACCESS_TOKEN_KEY } from '../../../../apps/storefront/src/utils/customerSession.ts'
import { unavailableClassified } from '../../../../apps/storefront/src/utils/classifiedDestination.ts'
import { classifiedDestination, sellerOrderFromSearch } from '../../../../apps/storefront/src/utils/notificationDestination.ts'
import { captureCartArt, flyIntoCart } from './cartProductFlight'
import { createClassifiedsApi } from '../services/classifieds'
import { CLASSIFIED_IMAGE_MAX, imageProblem, prepareImage } from '../../../../apps/storefront/src/utils/classifiedImages.ts'
import { liveSessionEvent } from '../services/liveCommerce'
import { prepaidFocusFromSearch, walletFocusFromSearch } from '../domain/notificationTarget'
import { rememberRecentView } from '../domain/recentViews.ts'
import { createNativeCommerce } from './nativeCommerce'
import { promotionSections, taskRoutes } from './routes'
import { reviewOrder, recentValue, renewSession, queuePart, decidePart } from '../domain/workflows'
import PartnersPage from '../pages/PartnersPage.vue'
import LivePartnersPage from '../pages/LivePartnersPage.vue'
import ClassifiedsPage from '../pages/ClassifiedsPage.vue'
import SearchFooter from '../components/SearchFooter.vue'
import SearchResults from '../components/SearchResults.vue'
import OrderReview from '../components/OrderReview.vue'
import TeamSession from '../components/TeamSession.vue'
import { createPanelHistory, writeStorefrontHistory } from './panelHistory'
import { Fragment, h, nextTick, reactive, render, watch } from 'vue'
import { useProductTour } from '../composables/useProductTour'
import { newFilter, currentShelfOptions, shelfLabel } from '../domain/shelf'
import { listHash, liveCatalogList, quickFilters, readListFilters } from '../domain/catalogList'
import { catalogPriceOptions, DEFAULT_FILTERS } from '../domain/catalogNavigation'
import ComboBreakdown from '../components/ComboBreakdown.vue'
import ComboCatalog from '../pages/ComboCatalog.vue'
import { hashFor, resolvePage, syncPage } from './router'
import { adjacentProductId } from '../domain/detailPresentation'
import { productStudioFrame } from '../domain/productStudio'
import { measureProductGround } from '../domain/productGround'
import ProductDetailTemplate from '../templates/ProductDetailTemplate.vue'
import AboutPage from '../pages/AboutPage.vue'
import AuthPage from '../pages/AuthPage.vue'
import CheckoutForm from '../forms/CheckoutForm.vue'
import PurchaseSummary from '../components/PurchaseSummary.vue'
import { checkoutFields, validateForm } from '../forms/validation'
import { contentRoutes, contentViewForSlug, isContentView } from './routes'
import { createDetailBackdrop } from './detailBackdrop'
import { bridgeDecodedArtwork, decodeArtwork, withinBudget } from './motionArtwork'
import { addsToGroup, cartWord, groupPaused } from '../domain/addTarget'
import { showroomTiming } from './motionTiming'
import { extractProductTheme, primeProductTheme } from '../domain/productTheme'
import { createHtmlShelfMotion } from './htmlShelfMotion'
import { createShelfTouch, createShelfWheel, horizontalSwipe, leavesSwipeAxis, nextShelfRow, shelfRowStops } from './shelfNavigation'
import { captureShelfFlight, pinShelfFlight, playShelfFlight, shelfFlightTarget } from './shelfProductFlight'
import { leaveSpatialHome } from './spatialMotion'
import { usesLightStage, refreshStageContrast } from './stageContrast'
import { animate, rise, settledFrame as clearFrame, enterProduct, sweepProduct, settleShowroomArt, settleDetailUnit } from './productEntry'
import { revealHtmlProduct } from './htmlProductWave'
import CartLines from '../components/CartLines.vue'
import DrawerPanel from '../components/DrawerPanel.vue'
import PageSectionNav from '../components/common/PageSectionNav.vue'
import SectionHubPage from '../pages/SectionHubPage.vue'
import GroupCheckoutPage from '../components/GroupCheckoutPage.vue'
import { groupCheckoutPath, readGroupCheckoutPath } from './groupCheckoutRoute'
import OfficeLinks from '../components/OfficeLinks.vue'
import ProductCard from '../components/ProductCard.vue'
import SellerSourceFilter from '../components/SellerSourceFilter.vue'
import { parseSellerSource, validSellerId } from '../domain/seller'
import SearchDrawer from '../components/SearchDrawer.vue'
import VoucherOptions from '../components/VoucherOptions.vue'
import ItemPhoto from '../components/ItemPhoto.vue'
import ChoiceGroup from '../components/common/ChoiceGroup.vue'
import ChoiceTabs from '../components/common/ChoiceTabs.vue'
import LoadingState from '../components/common/LoadingState.vue'
import { TabsContent } from 'reka-ui'
import { action as uiAction, iconAction, glyph, submitAction, smallAction, stack, emptyState, message as uiMessage, line as uiLine, pair, validated } from './drawerViews'
import { adTypes, adDetail, adFields, reportReasons, memberField, teamNameField, voucherField } from '../forms/validation'
import { trimDraft } from '../../../../apps/storefront/src/utils/classifiedRules.ts'
import { catalog, stores, samples, themes, volumes, labels, variantId, ids,
 combos, comboByKey, itemFor, vouchers, shopSections, newProducts, suggestedBest, promotions, plain, knownItem, catalogState, isDemoSize, browseCombos, liveCategories, liveNew, itemCount, liveStockProblem, stockUnits, liveUnitOptions, liveStockRevision } from '../domain/catalog'
import { packStyle } from '../domain/artwork'
import { money, reduction } from '../domain/format'
import { allocations, total, voucherEligibleTotal } from '../domain/cart'


/** Compatibility controller for the original motion, routes, and demo flows. */
export function startStorefront(shell,shopping,commerce) {
const {chrome,search:searchModel}=shell
const {session:state,collectionIds,suggested:bestSellers}=shopping
const $ = (sel,root=document) => root.querySelector(sel)
const $$ = (sel,root=document) => [...root.querySelectorAll(sel)]
const html = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const svg = (id,c='') => `<svg class="ico ${c}" aria-hidden="true"><use href="#${id}"/></svg>`
const btn = (act,label,style='main',attrs='') => `<button class="btn ${style}" data-act="${act}" ${attrs}>${label}</button>`
const icon = (act,label,name,id='',cls='') => `<button type="button" class="icon-btn ${cls}" aria-label="${html(label)}" title="${html(label)}" data-act="${act}" data-id="${id}">${svg(name)}</button>`
const viewport=$('#viewport'),stage=$('#stage'),drawer=$('#drawer-host'),groupCheckoutHost=$('#group-checkout-host'),toast=$('#toast')
const showFormError=(feedback,message)=>{feedback.error=message;nextTick(()=>$('.form-error',drawer)?.scrollIntoView({block:'nearest'}))}
const compactHeader=matchMedia('(max-width:800px),(max-width:1000px) and (max-aspect-ratio:11/10),(orientation:landscape) and (max-height:525px)')
const mobile=matchMedia('(max-width:740px),(max-aspect-ratio:11/10)')
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
const backdrop=createDetailBackdrop(stage)
let retireProductSweep=null, pendingDetailStep=0, cancelShelfFlight=null
let pageMotion=null
if('scrollRestoration' in history)history.scrollRestoration='manual'
function art(idx){
 const p=catalog[idx]
 if(p?.sourceId)return p.image
  ?`<img class="pack api-pack" src="${html(p.image)}" alt="" draggable="false" decoding="async">`
  :`<i class="pack api-pack api-pack-empty" aria-hidden="true">${svg('bag')}</i>`
 const {atlas,style}=packStyle(idx)
 return `<i class="pack ${atlas}" aria-hidden="true" style="--art-ratio:${style['--art-ratio']};aspect-ratio:${style.aspectRatio};background-size:${style.backgroundSize};background-position:${style.backgroundPosition}"></i>`
}
const photo=(i,extra='')=>`<span class="photo ${extra}">${art(i)}</span>`
function itemPhoto(id,extra=''){
 const combo=comboByKey[id]
 if(!combo)return photo(id,extra)
 const parts=combo.displayParts??combo.parts
 return `<span class="photo combo-photo ${extra}" style="--parts:${parts.length}">${parts.map(i=>`<span>${art(i)}</span>`).join('')}</span>`
}
const frameSample=new URLSearchParams(location.search).get('khung')
const live=catalogState!=='demo'
let liveCount=0,liveBusy=false,cartWriteVersion=0

async function refreshLiveCount(){
 if(!commerce||liveBusy)return
 const readVersion=cartWriteVersion
 try{
  const count=await commerce.count()
  if(readVersion===cartWriteVersion){liveCount=count;chrome.count=count}
 }catch{/* API outage must not invent cart contents. */}
}
function demoOnly(title,hash){
 const layer=hash==='rao-vat'?'ads':hash==='gian-hang'?'stores':undefined
 const cta=uiAction('open-demo','Mở demo','main',{'data-demo':hash})
 if(!layer)return panel(title,uiMessage('Chức năng này hiện chỉ có trong bản demo.'),cta,'menu')
 return panel(title,h(SectionHubPage,{title},()=>h('section',{class:'content-card v43-hub-placeholder'},[
  emptyState(layer==='ads'?'board':'store','Chưa mở trong bản thật','Bạn có thể xem thử giao diện mẫu. Dữ liệu thử không ảnh hưởng giỏ hay đơn hàng của bạn.',[cta]),
 ])),null,'menu',false,false,{layer,headerAction:layer})
}


const makeId=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('')
if(state.group&&!state.group.id)state.group.id=makeId()
let scenario='',priceNotice=null,stockNotice='',submission=null,checkoutNotice='',cartDrafts=shopping.drafts
const isGuest=()=>!!(groupMode()&&state.group.guest)
const isLocked=()=>Boolean(groupMode()&&(state.group.locked||state.group.deadline&&state.group.deadline<=Date.now()))
function updateLog(label,target){
 state.updates=[{label,target,at:Date.now()},...state.updates].slice(0,30)
}
function activity(){
 panel('Thông báo',state.updates.length?h('div',state.updates.map(note=>
  smallAction('open-update',note.label+' · '+localTime(note.at),'activity-link',{'data-target':note.target})))
  :emptyState('bell','Chưa có thông báo','Cập nhật về nhóm và đơn hàng sẽ hiện ở đây.'),null,'menu')
}
function favorites(){
 if(live)return native.account('wishlist')
 const products=state.favorites.filter(k=>!k.startsWith('combo-')).map(Number)
 const sets=state.favorites.filter(k=>k.startsWith('combo-'))
 panel('Yêu thích',state.favorites.length?h('div',{id:'results'},[h(SearchResults,{products,sets,store:null,basket:basket()})])
  :emptyState('heart','Chưa lưu món nào','Vào chi tiết món, mở thông tin và chọn Lưu yêu thích.'),null,'menu')
 syncSearchResults()
}
function favoriteLink(){
 if(live)return smallAction('favorite','Cập nhật yêu thích','case-entry',{},'heart')
 const key=String(route.i)
 return smallAction('favorite',state.favorites.includes(key)?'Bỏ khỏi yêu thích':'Lưu yêu thích','case-entry',{},'heart')
}
const cartId=()=>groupMode()?state.group.id:'personal'
const remembered=new Map()
const getSku=id=>itemFor(id)?.parts||[Number(id)]
const titleOf=id=>String(itemFor(id)?.name||'')

let route={view:'home',i:0},shopOrigin=null,comboOrigin=null,detailIds=ids,serve=1,shop=null,quantity=1,product=0,timer,saved=true
const groupMode=()=>state.group&&state.inGroup
const me=()=>groupMode()?state.group.members[state.group.active]:null
const basket=()=>groupMode()?me().items:state.personal
const members=()=>groupMode()?state.group.members:[{name:'',items:state.personal}]
const sum=(prices=true)=>members().reduce((v,m)=>v+total(m.items,prices),0)
const voucherSubtotal=()=>members().reduce((v,m)=>v+voucherEligibleTotal(m.items),0)
const voucherCode=()=>groupMode()?state.group.voucher:state.voucher
const selectedVoucher=()=>vouchers.find(v=>v.code===voucherCode())
const discount=()=>{const v=selectedVoucher();return v&&voucherSubtotal()>=v.min&&!expiredCode(v)?Math.min(v.amount,voucherSubtotal()):0}
const payable=()=>sum()-discount()
function saveVoucher(code){
 if(groupMode())state.group.voucher=code
 else state.voucher=code
 save()
}
function setVoucher(code,fromCart){
 if(isGuest()){notifyRole();return}
 if(expiredCode({code})){
  if(fromCart)$('#voucher-message').textContent='Mã '+code+' đã hết hạn.'
  else notify('Mã '+code+' đã hết hạn.')
  return
 }
 const v=vouchers.find(v=>v.code===code)
 if(v&&voucherSubtotal()<v.min){
  const message='Cần thêm '+money(v.min-voucherSubtotal())+' món nguyên giá để dùng mã '+v.code+'.'
  if(fromCart)$('#voucher-message').textContent=message
  else notify(message,'cart','Xem giỏ')
  return
 }
 priceNotice=null
 saveVoucher(code)
 if(fromCart)cart()
 else notify('Đã áp dụng '+code,'cart','Xem giỏ')
}
function updateCart(){
 chrome.count=live?liveCount:sum(false)
 if(!live){chrome.group=Boolean(groupMode());chrome.locked=isLocked();chrome.member=me()?.name??''}
 const vouchersView=$('.voucher-grid',stage)
 if(vouchersView)render(voucherOptions(false),vouchersView)
 const labelNow=!groupMode()?'':isLocked()?'Đã khóa giỏ nhóm':'Đang chọn cho '+me().name
 for(const tag of $$('.active-member, .tour-person')){
  const compact=tag.matches('.tour-person')
  tag.hidden=!labelNow
  const compactLabel=compact&&groupMode()?(isLocked()?'Đã khóa':'Cho '+me().name):labelNow
  tag.textContent=compactLabel
  if(labelNow){tag.setAttribute('aria-label',labelNow+'. Quản lý nhóm');tag.title=labelNow}
  else{tag.setAttribute('aria-label','Đặt hàng nhóm');tag.removeAttribute('title')}
 }
 viewport.classList.toggle('has-team',!!groupMode())
}
function save(){
 if(selectedVoucher()&&sum()<selectedVoucher().min){
  if(groupMode())state.group.voucher=''
  else state.voucher=''
 }
 if(!demonstration&&!frameSample)saved=shopping.persist()
 updateCart()
 if(route.view==='group'&&$('.project-board',stage)&&state.group&&!creatingProject)redrawGroup()
 if(scenario||viewport.dataset.locked!==String(isLocked())){viewport.dataset.locked=String(isLocked());syncProducts()}
}
function notify(message,action,label){
 clearTimeout(timer)
 toast.hidden=false
 toast.innerHTML=html(message)+(action?icon(action,label,'cart'):'')
 if(undoAddition&&action==='cart'&&!isLocked())toast.insertAdjacentHTML('beforeend','<button class="undo-add" data-act="undo-add">Hoàn tác</button>')
 timer=setTimeout(()=>{toast.hidden=true;undoAddition=null},5300)
}
function addedToCart(message,group,art=[]){
 toast.hidden=true
 // Keep feedback available when motion is disabled or a photo has not loaded.
 const status=$('#live')
 if(status)status.textContent=message
 nextTick(()=>{
  const target=$('#drawer[open] .search-basket')??(group?$('.group-mode-link[data-act=browse-group]'):null)??$('#topbar .cart-trigger')
  flyIntoCart(art,target)
 })
}
function pagination(i,what){
 return `<div class="pages" role="group" aria-label="Chọn banner nổi bật">${['Nước ngọt','Đồ ăn vặt'].map((label,n)=>`<button data-act="${what}" data-id="${n}" title="Banner ${n+1}: ${label}" aria-label="Banner ${n+1} trên 2: ${label}" aria-pressed="${i===n}">${svg('vertical')}</button>`).join('')}</div>`
}
function home(i){
 // Site v24's two original hero visuals. In live mode, never open a demo SKU.
 const illustration=i?0:8
 const coverAction=catalogState==='demo'?'detail':'browse'
 const coverLabel=(i?'Snack khoai tây':'DOP Classic')+(coverAction==='browse'?' · Xem danh mục sản phẩm':'')
 // In live mode the cover does the same thing as "Xem sản phẩm", so keyboard and screen reader users skip it.
 const coverRedundant=coverAction==='browse'?' tabindex="-1" aria-hidden="true"':''
 const cover=`<button type="button" class="showcase" data-act="${coverAction}" data-id="${illustration}" aria-label="${html(coverLabel)}"${coverRedundant}>${art(illustration)}</button>`
 return `<div class="home-fold"><div class="hero ${i?'salty':''}">
   ${cover}
   <div class="copy">
    <h1 class="signature-title">${i?'Giòn tan<br>giờ nghỉ':'Small money<br>Big Happiness'}</h1>
    <p>${i?'Snack giòn cho cả phòng.':'Ở nhà có vợ – Ở công ty có DOP.<br>Siêu thị đồ ăn vặt online tại văn phòng.<br><span class="extra-copy">Chọn món cho riêng bạn hoặc cả nhóm.</span>'}</p>
    <div class="hero-actions">
     <button type="button" data-act="browse" class="icon-btn explore solid" aria-label="Xem sản phẩm" title="Xem sản phẩm">${svg('bag')}<span class="home-explore-caption">Xem sản phẩm</span></button>
    </div>
   </div>
   ${pagination(i,'slide')}
  </div>
  <section class="promos office-links" aria-label="Tiện ích văn phòng"></section>
  </div>
  ${homeTour()}`
}
let activeTour=null
const shopIcons=['grid','spark','discount','flame','bundle','ticket']
const {homeTour,mountTour,tourSections,tourPreset,tourSample,refresh}=useProductTour({viewport,svg,shopIcons,isDrawerOpen:()=>drawerOpen,setHeaderSection:section=>{if(chrome.view==='home')chrome.department=section}})
// The miniature is absolutely positioned and cannot displace another card.
// The shelf and all product entry points use the same base items. Sizes
// remain options on a product, never separate items in the catalog.
// "Sản phẩm" already shows as the current tab; keep it for screen readers only.
// Every category keeps its script title on the left and the chips on the right, "Tất cả" included,
// so switching category never shifts the bar.
function setShelfTitle(h1,title){h1.textContent=title;h1.classList.remove('sr')}
function shelf(category){
 return `<div class="shelf-links">
   <div class="shelf-heading">
    <h1 class="signature-title">${shelfLabel(category)}</h1><div class="shelf-filter-outlet"></div>
   </div>
   <button type="button" class="active-member" data-act="group"></button>
  </div>
  <div class="shelf-grid breathe" id="shop-grid" role="region" aria-label="${shelfLabel(category)}">
  </div>
  <div class="pages" role="group" aria-label="Trang sản phẩm"></div>`
}

let shelfEvents=null
function mountShelf(screen){
 const events=new AbortController()
 const grid=$('.shelf-grid',screen),markers=$('.pages',screen)
 // Touch owns touch swipes. Pointer events are only for mouse/pen so a
 // physical touch cannot navigate twice through pointerup + touchend.
 const shelfTouch=createShelfTouch()
 let pointerStart=null,swiped=false
 const eligible=target=>shelfInputAllowed(screen)&&target instanceof Element&&grid.contains(target)&&
  !target.closest('.card-controls,.touch-cart,input,textarea,select,[contenteditable],button:not(.shop-card-link),a:not(.shop-card-link)')
 const resetInput=()=>{shelfTouch.cancel();pointerStart=null;swiped=false}
 const swipe=(direction,event)=>{
  if(!direction||!shelfInputAllowed(screen)||event.defaultPrevented||!event.cancelable)return
  // Suppress the compatibility click even at a catalog boundary.
  event.preventDefault()
  shelfCategory(direction)
  swiped=true // filterShop invalidates the old contact, not its compatibility click
 }
 const opts={signal:events.signal,passive:true}
 window.addEventListener('touchstart',event=>{
  resetInput()
  shelfTouch.start(event.touches,eligible(event.target),revision)
 },opts)
 window.addEventListener('touchmove',event=>{
  // Reserve only clear horizontal motion while cancelable. Native vertical
  // scrolling/pinch remain untouched; an uncancelable end cannot navigate.
  const horizontal=shelfTouch.move(event.touches,shelfInputAllowed(screen)&&!event.defaultPrevented,revision)
  if(horizontal&&event.cancelable)event.preventDefault()
 },{signal:events.signal,passive:false})
 window.addEventListener('touchend',event=>{
  // end() always retires the contact, even on a blocked/malformed end.
  const direction=shelfTouch.end(event.changedTouches,event.touches.length,
   shelfInputAllowed(screen)&&event.cancelable&&!event.defaultPrevented,revision)
  swipe(direction,event)
 },{signal:events.signal,passive:false})
 window.addEventListener('touchcancel',resetInput,opts)
 window.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch')return
  resetInput()
  if(event.isPrimary&&event.button===0&&eligible(event.target))
   pointerStart={pointerId:event.pointerId,clientX:event.clientX,clientY:event.clientY,revision}
 },opts)
 window.addEventListener('pointermove',event=>{
  if(pointerStart&&event.pointerId===pointerStart.pointerId&&leavesSwipeAxis(pointerStart,event))pointerStart=null
 },opts)
 window.addEventListener('pointercancel',event=>{
  if(pointerStart?.pointerId===event.pointerId)pointerStart=null
 },opts)
 window.addEventListener('pointerup',event=>{
  if(event.pointerType==='touch'||!pointerStart||pointerStart.pointerId!==event.pointerId)return
  const start=pointerStart
  pointerStart=null
  if(start.revision===revision)swipe(horizontalSwipe(start,event),event)
 },{signal:events.signal,passive:false})
 window.addEventListener('blur',resetInput,opts)
 window.addEventListener('pagehide',resetInput,opts)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput()},opts)
 grid.addEventListener('click',event=>{
  if(swiped&&event.detail){
   event.stopPropagation()
   event.preventDefault()
   swiped=false
  }
 },{capture:true,signal:events.signal})
 let anchors=[]
 function mark(){
  const position=window.scrollY
  const active=anchors.reduce((a,y,i)=>Math.abs(y-position)<Math.abs(anchors[a]-position)?i:a,0)
  ;[...markers.children].forEach((b,i)=>{
   if(b.getAttribute('aria-pressed')!==String(i===active))b.setAttribute('aria-pressed',i===active)
  })
 }
 function size(){
  const css=getComputedStyle(grid)
  const cols=Math.max(1,Number(css.getPropertyValue('--cols'))||4)
  const rows=Math.max(1,Number(css.getPropertyValue('--rows'))||2)
  const lines=Math.ceil(grid.childElementCount/cols)
  const height=grid.firstElementChild?.getBoundingClientRect().height||0
  anchors=[]
  const pagedShelf=matchMedia('(max-width:560px) and (orientation:portrait)').matches
  const first=grid.firstElementChild?.offsetTop??0
  for(let start=0;start<lines;start+=rows){
   const card=grid.children[start*cols]
   anchors.push(pagedShelf&&card?card.offsetTop-first:Math.max(0,Math.min(start,lines-rows))*height)
  }
  const count=String(grid.childElementCount)
  if(markers.dataset.count!==count){
   markers.dataset.count=count
   markers.setAttribute('aria-label',count+' sản phẩm · Chọn trang')
  }
  if(anchors.length!==markers.childElementCount){
   markers.innerHTML=anchors.map((_,i)=>`<button type="button" data-id="${i}" aria-label="Trang ${i+1} trên ${anchors.length}" title="Trang ${i+1}">${svg('vertical')}</button>`).join('')

  }
  mark()
 }
 markers.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  const page=+b.dataset.id+1
  if(route.filters){
   route.filters={...route.filters,page}
   linkTo('shelf',route.i,true,route.filters)
  }
  window.scrollTo({top:anchors[page-1],behavior:reduce.matches?'instant':'smooth'})
 },{signal:events.signal})
 window.addEventListener('scroll',mark,{passive:true,signal:events.signal})
 window.addEventListener('resize',size,{passive:true,signal:events.signal})
 const motion=createHtmlShelfMotion(screen,reduce)
 const warm=(event)=>{
  if(navigator.connection?.saveData)return
  const link=event.target.closest?.('.shop-card-link[data-act=detail]')
  const product=link&&catalog[Number(link.dataset.id)]
  if(product?.image)void extractProductTheme(product.image)
 }
 grid.addEventListener('pointerover',warm,{passive:true,signal:events.signal})
 grid.addEventListener('focusin',warm,{signal:events.signal})
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(size):null
 observer?.observe(grid)
 size()
 return {size,resetInput,enter:motion.enter,leave:motion.leave,topFor(page){return anchors[Math.max(0,Math.min(anchors.length-1,page-1))]??0},destroy(){events.abort();observer?.disconnect();motion.destroy()}}
}
function liveShelfItems(category,filters){
 if(catalogState==='demo')return collectionIds(0,category)
 return liveCatalogList(filters??readListFilters({},category)).items
}
function catalogShelf(filters){
 if(filters.category==='all'&&filters.quick==='new')return newFilter
 return liveCategories.find(c=>c.id===filters.category)?.value??0
}
function liveShelfTitle(category,filters){
 return filters?.category==='combo'?'Combo':shelfLabel(category)
}
function filterShop(category){
 if(!shelfInputAllowed(stage.lastElementChild)||!currentShelfOptions().some(o=>o.value===category&&!o.disabled))return
 retireShelfInput()
 if(route.filters){
  const next={...route.filters,...(category===newFilter?{category:'all',quick:'new'}:{
   category:liveCategories.find(c=>c.value===category)?.id??'all',quick:route.i===newFilter?'all':route.filters.quick,
  }),page:1}
  return go('shelf',category,'push',0,1,1,next)
 }
 if(category===route.i){window.scrollTo(0,0);return}
 route.i=category
 syncPage(route.view,category,1)
 linkTo('shelf',category,true)
 const screen=stage.lastElementChild,grid=$('.shelf-grid',screen)
 mountShelfFilters(screen,category)
 const products=collectionIds(0,category)
 mountProductGrid(grid,products,true)
 setShelfTitle($('.shelf-heading h1',screen),shelfLabel(category))
 grid.setAttribute('aria-label',shelfLabel(category))
 window.scrollTo(0,0)
 shelfEvents.size()
 syncProducts()
 syncChrome('shelf',category)
 $('#live').textContent=shelfLabel(category)+', '+products.length+' sản phẩm'
 shelfEvents.enter('filter')
}

function detailSequence(id,origin){
 if(searchReturn?.results?.includes(id))return searchReturn.results
 let list
 if(origin?.view==='shelf')list=liveShelfItems(origin.i,origin.filters).filter(k=>typeof k==='number')
 else if(origin?.view==='shop')list=collectionIds(origin.i)
 else if(origin?.view==='home'){
  const section=Number($('.tour-all:not([hidden])')?.dataset.id)
  if(section===1||section===2)list=collectionIds(section).slice(0,6)
 }
 return list?.includes(id)?list:collectionIds(0,catalog[id].cat)
}

function itemStatus(p,best){
 return [(newProducts.includes(p.id)||liveNew.includes(p.id))&&'Mới',best.includes(p.id)&&'Bán chạy'].filter(Boolean)
}
function mountProductGrid(grid, products, shelf) {
 if (!grid) return
 const tour=grid.classList.contains('tour-row')
 const onAdd=(id,count,origin)=>playing?stopReel():add(id,count,origin)
 if(!products.length&&catalogState!=='demo'){
  const failure=catalogState==='error'
  render(h('div',{class:'catalog-status',role:'status'},[
   failure?'Chưa tải được dữ liệu sản phẩm.':'Chưa có sản phẩm trong mục này.',
   failure?h('button',{type:'button',class:'btn light','data-act':'reload-live-catalog'},'Thử lại'):null,
  ]),grid)
  return
 }
 render(h(Fragment,products.map(id=>h(ProductCard,{key:id,item:id,shelf,tour,add:onAdd}))),grid)
}
function displayGrid(section){
 return `<div class="shop-grid mirror ${section===2?'promo-list-grid':'breathe'}"></div>`
}

function mountShelfFilters(screen,category){

 const options=currentShelfOptions()
 render(h('div',{class:'v43-shelf-filter-set'},[
  h(ChoiceGroup,{class:'shop-filters',value:category,label:'Loại sản phẩm',controls:'shop-grid',
   options,showLabels:true,onChange:filterShop}),
  h('label',{class:'shelf-compact-select'},[
   h('span',{class:'shelf-filter-trigger','aria-hidden':'true'},[
    h('svg',{class:'ico'},[h('use',{href:'#shelf-filters-icon'})]),'Lọc',
   ]),
   h('select',{'aria-label':'Lọc theo danh mục','aria-controls':'shop-grid',value:category,onChange:event=>filterShop(Number(event.target.value))},
    options.map(option=>h('option',{value:option.value,disabled:option.disabled},option.label))),
  ]),
  catalogState==='ready'?h(SellerSourceFilter,{value:parseSellerSource(route.filters?.source),controls:'shop-grid',
   onChange:source=>{
    if(!shelfInputAllowed(screen))return
    const filters={...route.filters,source,page:1}
    void go('shelf',catalogShelf(filters),'push',0,1,1,filters).then(()=>{
     $('.v43-shelf-filter-set .seller-source-filter select',stage.lastElementChild)?.focus({preventScroll:true})
    })
   }}):null,
 ]),$('.shelf-filter-outlet',screen))
}
const cardObserver='IntersectionObserver' in window?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  target.classList.toggle('in-view',isIntersecting)
  if(!isIntersecting||target.dataset.arrived)continue
  target.dataset.arrived='1'
  if(reduce.matches)continue
  const delay=Number(target.dataset.motionDelay)
  const art=$('.shop-art',target)
  if(target.closest('.combo-grid')){
   // The attached HTML reveals combo artwork horizontally as it enters view.
   const enter=animate(art,[{opacity:0,transform:'translateX(-6vw)',filter:'blur(6px)'},
    {opacity:1,offset:.65},clearFrame],440,delay)
   if(enter)enter.id='html-combo-card-entry'
  }else settleShowroomArt(art,mobile.matches?12:20,mobile.matches?246:300,delay)
 }
},{threshold:.06}):null
function revealCards(root){
 $$('.shop-card',root).forEach((card,i)=>{
  if(!cardObserver){card.classList.add('in-view');return}
  card.dataset.motionDelay=String((i%(mobile.matches?2:4))*40)
  cardObserver.observe(card)
 })
}
function clearCardObservers(root){
 if(cardObserver)$$('.shop-card',root).forEach(card=>cardObserver.unobserve(card))
}
function shopPage(section){
 if(section===4)return '<div class="shop-inner"></div>'
 const note=section===3&&ids.some(id=>state.ordered[id]>0)?'Theo đơn thử trên thiết bị này.':''
 const products=section===5?`<div class="voucher-grid"></div>`:displayGrid(section)
 return `<div class="shop-inner">
  <div class="shop-heading">
   <h1 class="signature-title">${section===3&&note?'Bạn thường mua':shopSections[section][0]}</h1>
   ${section===2||section===5?'<div class="promo-nav-outlet"></div>':''}
  </div>
  <button class="active-member shop-member" data-act="group"></button>
  ${note?`<p class="shop-note">${note}</p>`:''}${products}
 </div>`
}

const factsNames=['Năng lượng','Chất béo','Natri','Carb','Chất đạm']

function facts(p){
 return h('div',{class:'facts'},[h('h2','Thông tin dinh dưỡng'),h('div',{class:'table'},
  p.facts.map((v,i)=>h('div',[h('small',factsNames[i]),h('b',v+[' kcal',' g',' mg',' g',' g'][i]),
   h('span',(v/[20,.78,23,2.75,.5][i]).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%')]))),
  h('p',{class:'note'},['Số liệu minh họa cho một phần '+p.amount+'.',h('br'),'Tỷ lệ dựa trên khẩu phần 2.000 kcal mỗi ngày.']),
 ])
}
const currentId=()=>route.view!=='detail'?route.i:isDemoSize(route.i)?variantId(route.i,serve)
 :liveUnitOptions(route.i).includes(serve)?serve:route.i
function mountDetail(screen){
 const id=currentId()
 let limit=99-(basket()[id]||0)
 while(limit>1&&stockProblem(id,limit))limit--
 const neighbors=route.view==='detail'
  ?[-1,1].map(d=>adjacentProductId(detailIds,route.i,d))
  :route.view==='combo'
   ?(()=>{const keys=comboKeys(),idx=keys.indexOf(route.i);return keys.length>1&&idx>=0?[-1,1].map(d=>keys[(idx+keys.length+d)%keys.length]):[]})()
   :[]
 render(h(ProductDetailTemplate,{limit:Math.max(1,limit),stockRevision:liveStockRevision.value,item:route.i,size:serve,selectedId:id,liveActions:live&&catalogState==='ready'&&!!itemFor(id).sourceId,neighbors,fromSearch:Boolean(searchReturn),onSize:chooseSize}),$('.detail-outlet',screen))
}
// Adjacent packs warm in idle time. A cold navigation holds the current
// product briefly rather than changing the visible buy controls too soon.
const warmDetailPacks=new Map()
function supportDetailPack(id){
 const product=catalog[id]
 return product?.image&&(productStudioFrame(product.sourceId,product.image)?.src||product.image)
}
function prepareDetailPack(id,priority='low',mounted){
 const src=supportDetailPack(id)
 if(!src)return null
 const existing=warmDetailPacks.get(src)
 if(existing){
  if(priority==='high')existing.image.fetchPriority=priority
  return existing
 }
 const image=mounted||document.createElement('img')
 if(!mounted){image.fetchPriority=priority;image.src=src}
 const pack={image,ready:false,failed:false,pending:null}
 warmDetailPacks.set(src,pack)
 if(warmDetailPacks.size>6)warmDetailPacks.delete(warmDetailPacks.keys().next().value)
 pack.pending=decodeArtwork(image).then(ok=>{
  pack.ready=ok;pack.failed=!ok
  if(ok&&priority==='low'&&!mounted)void extractProductTheme(src)
  if(!ok&&warmDetailPacks.get(src)===pack)warmDetailPacks.delete(src)
  return ok
 })
 return pack
}
function warmAdjacentDetail(screen){
 if(navigator.connection?.saveData)return
 const origin=route.i
 const warm=()=>{
  if(route.view!=='detail'||route.i!==origin||stage.lastElementChild!==screen)return
  for(const direction of [1,-1])prepareDetailPack(adjacentProductId(detailIds,origin,direction))
 }
 if(typeof requestIdleCallback==='function')requestIdleCallback(warm,{timeout:250})
 else setTimeout(warm,100)
}
let detailIntent=0
function stepDetail(next,direction){
 const screen=stage.lastElementChild,visibleRevision=revision,token=++detailIntent
 const rail=$('.detail-switcher',screen)
 const clearCue=()=>{
  rail?.removeAttribute('aria-busy')
  if(rail)delete rail.dataset.pendingDirection
 }
 clearCue()
 const commit=()=>{
  if(detailIntent!==token||revision!==visibleRevision||route.view!=='detail'||stage.lastElementChild!==screen||drawerOpen)return
  void go('detail',next,'push',0,1,direction)
 }
 const ready=prepareDetailPack(next,'high')
 if(!ready||ready.ready||ready.failed){commit();return}
 const timings=showroomTiming.detail
 if(rail)rail.dataset.pendingDirection=direction<0?'prev':'next'
 const cue=setTimeout(()=>{
  if(detailIntent===token&&revision===visibleRevision&&stage.lastElementChild===screen)
   rail?.setAttribute('aria-busy','true')
 },timings.waitingCue)
 void withinBudget(ready.pending,timings.photoBudget,false).then(()=>{
  clearTimeout(cue)
  if(detailIntent===token)clearCue()
  commit()
 })
}
function chooseSize(i,write=true){
 if(route.view!=='detail')return
 const demoSize=isDemoSize(route.i),units=liveUnitOptions(route.i)
 if(demoSize?!volumes[i]:!units.includes(i)&&i!==1)return
 serve=i
 const id=currentId(),product=catalog[id],active=stage.lastElementChild
 mountDetail(active)
 backdrop.show(active,product)
 settleDetailUnit($('.detail-stage .feature',active))
 syncPage(route.view,route.i,serve)
 if(write)try{writeStorefrontHistory(history.state,'',variantHash(route.i,serve))}catch{}
 syncProducts()
 $('#live').textContent=product.amount+' · '+money(product.price)
}

// The automatic demo uses the same views and transitions as normal navigation.
let revision=0,playing=false,reelTimers=[],dragStart=null
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function startHome(screen,fullEntrance,animateHeader){
 const riseHome=(selector,distance,delay,duration,blur=5)=>{
  // An independent translate leaves the mobile artwork's resting rotation intact.
  const effect=animate($(selector,screen),[
   {opacity:0,translate:'0 '+distance,filter:'blur('+blur+'px)'},
   {opacity:1,offset:.55},
   {opacity:1,translate:'0 0',filter:'none'}
  ],duration,delay)
  if(effect)effect.id='html-home-entry'
 }
 // Keep the shared header anchored on return navigation.
 if(animateHeader)rise($('#topbar'),'-115%',30,380)
 if(fullEntrance){
  riseHome('.office-link.white','105%',15,345)
  riseHome('.office-link.black','115%',0,330)
  riseHome('.office-link.blue','115%',28,360)
  riseHome('.promos .play','42vh',0,380)
  riseHome('.hero-switch','42vh',15,380)
  riseHome('.hero .pages','28vh',225,375)
 }
 riseHome('.hero .showcase','70vh',fullEntrance?88:0,fullEntrance?545:390,14)
 riseHome('.hero h1','52vh',fullEntrance?112:0,435,9)
 riseHome('.hero .copy p','40vh',fullEntrance?200:55,412)
 riseHome('.hero-actions','35vh',fullEntrance?285:105,395)
}
function leave(view,next){
 if(reduce.matches)return 0
 const screen=stage.lastElementChild
 if(!screen)return 0
 if(view==='shelf')return shelfEvents?.leave()??0
 if((next==='detail'||next==='combo')&&view!==next){
  animate(screen,[{opacity:1},{opacity:.68}],140,0,'ease-out','forwards')
  return 140
 }
 if(view==='home'&&next==='home'){
  if(window.scrollY>innerHeight*.5)return 0
  const drop=(selector,delay,y,duration)=>animate($(selector,screen),[
   clearFrame,{opacity:1,offset:.36},{opacity:0,transform:`translateY(${y})`,filter:'blur(10px)'}
  ],duration,delay,'cubic-bezier(.6,.01,.68,.42)','forwards')
  drop('.home-fold .copy',0,'55vh',240)
  drop('.home-fold .showcase',20,'73vh',245)
  return 265
 }
 if(view==='home'){
  if(window.scrollY>innerHeight*.5)return 0
  const nodes=['.copy','.showcase','.promos','.pages']
  nodes.forEach(selector=>animate($(selector,screen),[
   {opacity:1},{opacity:0}
  ],145,0,'ease-out','forwards'))
  return 145
 }
 if(view==='group'){
  animate(screen,[{opacity:1},{opacity:0}],140,0,'ease-out','forwards')
  return 140
 }
 if(view==='combo'&&next!=='combo'){
  animate(screen,[{opacity:1},{opacity:0}],140,0,'ease-out','forwards')
  return 140
 }
 if(view==='detail'&&next!=='detail'){
  animate(screen,[{opacity:1},{opacity:0}],135,0,'ease-out','forwards')
  return 135
 }
 return 0
}
function syncChrome(view,i){
 viewport.dataset.view=view
 const theme=view==='detail'?catalog[i].theme:0
 viewport.style.setProperty('--accent',themes[theme][2])
 chrome.view=view
 chrome.department=view==='combo'||view==='shop'&&i===4?4
  :view==='shop'&&[2,5].includes(i)||view==='detail'&&shopOrigin?.view==='shop'&&[2,5].includes(shopOrigin.i)?2
  :['shelf','detail','shop'].includes(view)?0:-1
 const title=isContentView(view)?contentRoutes[view].title:view==='group'?(i===1?'Lịch sử đơn nhóm':'Đặt hàng nhóm'):view==='home'?'Siêu thị đồ ăn vặt văn phòng':view==='shelf'?shelfLabel(i):view==='shop'?shopSections[i][0]:itemFor(i).name
 document.title=title+' · DOP Mart'
 $('#live').textContent=title
 updateCart()
}
const variantHash=(id,n)=>isDemoSize(id)?'#mon-'+id+(n===1?'':'?ml='+volumes[n])
 :hashFor('detail',id)+(n!==id&&liveUnitOptions(id).includes(n)?'?unit='+n:'')
const listPosition=()=>$('.combo-scroll',stage)?.scrollTop??window.scrollY
function routeHash(view,i,filters){
 if(view==='shelf'&&filters&&listHash(filters)!==listHash(readListFilters({},i)))return listHash(filters)
 return hashFor(view,i)
}
function linkTo(view,i,replace,filters,size=1){
 const item=view==='detail'||view==='combo'
 let info=replace&&item?history.state||{}:{}
 if(item&&!replace){
  const token=makeId()
  info={dopReturn:token}
  remembered.set(token,{origin:{...route},scroll:listPosition(),search:searchReturn})
  if(remembered.size>80)remembered.delete(remembered.keys().next().value)
 }
 try{writeStorefrontHistory(info,'',view==='detail'?variantHash(i,size):routeHash(view,i,filters),!replace)}catch{}
}
function focusReturnedCard(screen,ids){
 const barBottom=$('#topbar').getBoundingClientRect().bottom
 for(const id of new Set(ids)){
  if(id===undefined)continue
  const card=$(`.shop-card-link[data-act=detail][data-id="${id}"]`,screen)
  if(!card)continue
  const rect=card.getBoundingClientRect()
  if(rect.bottom<=Math.max(barBottom,rect.top)||rect.top>=innerHeight)continue
  card.focus({preventScroll:true})
  if(document.activeElement===card)return true
 }
 return false
}
async function go(view,i=0,mode='push',scroll=0,size=1,direction=1,requestedFilters){
 if(deferSellerExit(()=>go(view,i,mode,scroll,size,direction,requestedFilters)))return
 if(!groupCheckoutHost.hidden){clearGroupCheckoutPage();layers.detach();native.invalidate()}
 if(mode==='push'&&viewport.classList.contains('spatial-page-busy'))return
 retireShelfInput()
 if(route.view==='shelf'&&mode==='push')window.scrollTo({top:window.scrollY,behavior:'instant'})
 if(mode!=='push'){
  if(pageMotion){
   const old=pageMotion
   pageMotion=null
   old.progress(1).kill()
  }
  viewport.classList.remove('spatial-page-busy')
 }
 if(view==='shop'&&(i===0||i===1)){view='shelf';i=i===1?newFilter:0}
 if(view==='shop'&&i===4&&mode==='history')scroll=history.state?.comboY??scroll
 const filters=view==='shelf'&&catalogState!=='demo'?(requestedFilters??readListFilters({},i)):undefined
 if(filters)i=catalogShelf(filters)
 const restoreShelfScroll=view==='shelf'&&(mode==='history'||mode==='initial')&&Number.isFinite(history.state?.shelfY)
 if(restoreShelfScroll)scroll=Math.max(0,history.state.shelfY)
 if(drawerOpen)closeDrawer()
 if(layers.closing)await layers.closing
 toast.hidden=true
 const version=++revision
 const before=stage.lastElementChild,from=before&&route.view
 if(view!=='detail'&&view!=='combo'&&mode!=='history')searchReturn=null
 if(!live&&view==='group'&&from==='group'&&!before.inert){
  if(state.group&&!state.inGroup){state.inGroup=true;save()}
  if(creatingProject&&state.group){creatingProject=false;redrawGroup()}
  window.scrollTo(0,0)
  return
 }
 if(filters&&before&&from==='shelf'&&!before.inert&&shelfEvents&&mode!=='initial'&&listHash(filters)!==listHash(route.filters)){
  if(mode==='push'){
   try{writeStorefrontHistory({...history.state,shelfY:window.scrollY},'')}catch{}
   linkTo(view,i,false,filters)
  }
  route={view,i,filters}
  syncPage(view,i,1)
  mountShelfFilters(before,i)
  const grid=$('.shelf-grid',before),products=liveShelfItems(i,filters),title=liveShelfTitle(i,filters)
  mountProductGrid(grid,products,true)
  setShelfTitle($('.shelf-heading h1',before),title)
  grid.setAttribute('aria-label',title)
  shelfEvents.size()
  window.scrollTo({top:restoreShelfScroll?scroll:shelfEvents.topFor(filters.page),behavior:'instant'})
  syncProducts()
  syncChrome(view,i)
  $('#live').textContent=title+', '+products.length+' sản phẩm'
  shelfEvents.enter('filter')
  return
 }
 const pagePair=!reduce.matches&&!playing&&Boolean(before)&&
  (from==='home'&&view==='shelf'||from==='shelf'&&view==='home')
 const side=from===view&&(view==='detail'||view==='combo')&&!!before
 const first=mode==='initial'||mode==='replay'
 if(!first&&before&&view===route.view&&i===route.i&&(!filters||listHash(filters)===listHash(route.filters))&&!before.inert&&scroll!=='legacy'&&!(searchReturn&&mode==='push'&&side)){
  if(view==='detail'&&(isDemoSize(i)||liveUnitOptions(i).length)){
   if(mode==='history')chooseSize(size,false)
   else if(mode==='push'&&serve!==size)chooseSize(size)
  }
  if(view==='detail'&&searchReturn)detailIds=detailSequence(i,shopOrigin)
  const list=$('.combo-scroll',before)
  if(list)list.scrollTop=scroll
  else if(view==='shelf')window.scrollTo({top:scroll,behavior:'instant'})
  else window.scrollTo(0,scroll)
  updateCart();return
 }
 // Retire an interrupted reveal before reusing its incoming screen.
 pendingDetailStep=0
 retireProductSweep?.()
 cancelShelfFlight?.()
 cancelShelfFlight=null
 const detailSide=side&&view==='detail'&&!first
 const shelfReturn=view==='shelf'&&from==='detail'?[route.i,shopOrigin?.returnItem]:null
 const opening=from==='shelf'&&view==='detail'
 const exactReturn=shelfReturn&&shopOrigin?.view==='shelf'&&shelfReturn[0]===shelfReturn[1]&&
  shopOrigin.i===i&&listHash(shopOrigin.filters)===listHash(filters)
 const headerEdge=()=>$('#topbar').getBoundingClientRect().bottom
 const flight=!first&&!playing&&!reduce.matches&&!drawerOpen&&(opening||exactReturn)
  ?captureShelfFlight(before,opening?i:shelfReturn[0],opening,headerEdge()):null
 // The selected image detaches before the real shelf drops. Leave it pinned
 // while every card (including the selected card's label/price) exits.
 const openingPin=flight&&opening?pinShelfFlight(viewport,flight):null
 const returnScene=flight&&!opening?before:null
 const returnBounds=returnScene?.getBoundingClientRect()
 const exitGuard=openingPin?new AbortController():null
 if(openingPin){
  const originalArt=flight.source.pack.closest('.pair')??flight.source.pack
  const saved=originalArt.style.opacity
  originalArt.style.opacity='0'
  const cancel=()=>{
   exitGuard.abort()
   openingPin.ghost.remove()
   originalArt.style.opacity=saved
  }
  window.addEventListener('resize',cancel,{passive:true,signal:exitGuard.signal})
  window.visualViewport?.addEventListener('resize',cancel,{passive:true,signal:exitGuard.signal})
  const y=window.scrollY
  window.addEventListener('scroll',()=>{if(Math.abs(window.scrollY-y)>2)cancel()},{passive:true,signal:exitGuard.signal})
  reduce.addEventListener('change',cancel,{signal:exitGuard.signal})
  cancelShelfFlight=cancel
 }
 const heroControl=from==='home'&&view==='home'?document.activeElement?.closest('.hero-switch button:focus-visible,.hero .pages button:focus-visible'):null
 const heroFocus=heroControl?.dataset.act==='slide'?`.hero .pages [data-id="${heroControl.dataset.id}"]`:heroControl?`.hero-switch [data-act="${heroControl.dataset.act}"]`:null
 const directionalFocus=detailSide?document.activeElement?.closest('.detail-switcher .direction:focus-visible')?.dataset.act:null
 if(from==='detail')backdrop.clear(before)
 if(from==='shelf'&&view==='detail'&&catalog[i]?.image){
  const img=$(`.shop-card-link[data-act=detail][data-id="${i}"] .main-pack img`,before)
  if(img)primeProductTheme(img,catalog[i].image)
 }
 if(view==='detail'&&!side)prepareDetailPack(i,'high')
 if(pagePair)viewport.classList.add('spatial-page-busy')
 if(mode==='push'){
  if(from==='shop'&&route.i===4){
   try{writeStorefrontHistory({comboY:listPosition()},'')}catch{}
  }
  if(from==='shelf'){
   try{writeStorefrontHistory({...history.state,shelfY:window.scrollY},'')}catch{}
  }
  if(from==='partners'&&view!=='partners'){
   try{writeStorefrontHistory({...history.state,partnersY:window.scrollY},'')}catch{}
  }
  if(from==='home'&&view!=='home'){
   try{writeStorefrontHistory({homeY:window.scrollY},'')}catch{}
  }
  linkTo(view,i,view===from&&view!=='shop'&&view!=='partners'&&!(live&&view==='group')&&!filters,filters,size)
 }
 if(view==='combo'&&from!=='combo'&&mode==='push'){
  comboOrigin=['home','shop','shelf'].includes(from)?{...route,scroll:listPosition()}:null
 }
 if(view==='detail'&&from!=='detail'){
  shopOrigin=['shelf','shop','home','partners'].includes(from)?{...route,scroll:listPosition(),returnItem:i}:null
  detailIds=detailSequence(i,shopOrigin)
 }
 if(view==='detail'&&(!detailIds.includes(i)||searchReturn))detailIds=detailSequence(i,shopOrigin)
 if(view!=='detail')shopOrigin=null
 if(before){
  clearCardObservers(before)
  before.inert=true
  const leaving=pagePair&&from==='home'?leaveSpatialHome(before):null
  if(leaving)pageMotion=leaving
  const duration=first||flight&&!opening?0:leaving?leaving.duration()*1000:leave(from,view)
  if(duration&&openingPin){
   const exits=before.getAnimations({subtree:true}).filter(effect=>effect.id==='html-shelf-exit')
   await withinBudget(Promise.allSettled(exits.map(effect=>effect.finished)),duration+100,undefined)
  }else if(duration)await wait(duration)
  if(leaving){leaving.progress(1).kill();if(pageMotion===leaving)pageMotion=null}
  if(version!==revision)return
 }
 exitGuard?.abort()
 shelfEvents?.destroy()
 shelfEvents=null
 activeTour?.destroy()
 activeTour=null
 route={view,i,filters};serve=view==='detail'&&(isDemoSize(i)||liveUnitOptions(i).includes(size))?size:1
 syncPage(view,i,serve)
 if(view==='group'){
  creatingProject=false
  if(state.group&&!state.inGroup){state.inGroup=true;save()}
 }
 const screen=document.createElement('section')
 const theme=view==='detail'?catalog[i].theme:0
 screen.className='screen '+(view==='combo'?'detail combo-detail':view)+([1,3].includes(theme)?' dark-spec':'')
 screen.classList.toggle("brand-blue",theme===0)
 screen.classList.toggle('light-product',theme===3)
 screen.classList.toggle('midtone',[5,6].includes(theme))
 if(view==='detail')backdrop.show(screen,catalog[currentId()])
 if(view==='combo'){
  const colors=[...new Set(comboByKey[i].parts.map(id=>themes[catalog[id]?.theme]?.[1]).filter(Boolean))].slice(0,3)
  if(colors.length){
   const positions=['96% 8%','15% 75%','55% 110%']
   const gradients=colors.map((color,j)=>'radial-gradient(ellipse at '+positions[j]+', color-mix(in srgb, '+color+' 62%, #162b58), transparent 72%)')
   screen.style.setProperty('--combo-surface',gradients.join(', ') + ', #142d5d')
  }
 }
 const props=['base','bright','accent','under']
 props.forEach((name,j)=>screen.style.setProperty('--'+name,themes[theme][j]))
 const isProduct=view==='detail'||view==='combo'
 const isContent=isContentView(view)
 const hub=live&&(view==='group'||view==='shop'&&i===5)
 if(view==='partners')screen.classList.add('v43-public-hub')
 if(hub)screen.classList.add('v43-public-hub')
 const body=hub?'<div class="public-hub-outlet"></div>':isProduct?'<div class="detail-outlet"></div>':isContent?'<div class="content-outlet"></div>':({home,shelf,shop:shopPage,group:groupPage}[view])(i)
 screen.innerHTML='<div class="surface"></div>'+body
 if(hub)render(view==='group'?native.groupPage(i===1):native.voucherPage(),$('.public-hub-outlet',screen))
 if(!hub&&view==='shop'&&(i===2||i===5))render(h(PageSectionNav,{label:'Khuyến mãi',items:promotionSections,active:i===2?'offers':'vouchers',onNavigate:id=>go('shop',id==='offers'?2:5)}),$('.promo-nav-outlet',screen))
 if(view==='home')render(h(OfficeLinks),$('.office-links',screen))
 if(isProduct)mountDetail(screen)
 if(view==='group'&&!live)mountGroupForm(screen)
 if(view==='shelf'){
  mountShelfFilters(screen,i)
  setShelfTitle($('.shelf-heading h1',screen),liveShelfTitle(i,filters))
  $('.shelf-grid',screen).setAttribute('aria-label',liveShelfTitle(i,filters))
 }
 if(view==='shop'&&i===4){
  screen.classList.add('combo-catalog')
  const host=$('.shop-inner',screen)
  render(h(ComboCatalog,{items:collectionIds(4),add:(id,count,origin)=>add(id,count,origin)}),host)
 }
 if(isContent)render(view==='about'?h(AboutPage):view==='partners'?h(LivePartnersPage,{storeId:validSellerId(i)?i:undefined,addDish:addPartnerDish,captureDestination:partnerDestination,openDish:id=>go('detail',id)}):h(AuthPage,{mode:view,authenticate:live?native.authenticate:undefined,groupNotice:live?native.authNotice():''}),$('.content-outlet',screen))
 if(view==='shelf'||view==='shop'&&i!==5&&i!==4)
  mountProductGrid($('.shelf-grid,.shop-grid',screen),view==='shelf'?liveShelfItems(i,filters):collectionIds(i),view==='shelf')
 if(view==='home')
  $$('.tour-row',screen).forEach((row,index)=>mountProductGrid(row,collectionIds(tourSections[index]).slice(0,6),false))
 const clearOutlets=old=>{
  backdrop.clear(old)
  if(old.classList.contains('combo-catalog'))render(null,$('.shop-inner',old))
  for(const outlet of $$('.office-links,.shelf-grid,.shop-grid,.tour-row,.voucher-grid,.shelf-filter-outlet,.group-form-outlet,.session-outlet,.detail-outlet,.content-outlet,.promo-nav-outlet,.public-hub-outlet',old))render(null,outlet)
 }
 if(before&&!side&&!returnScene)clearOutlets(before)
 if(side&&!first&&!reduce.matches){
  before.classList.add('retiring')
  before.setAttribute('aria-hidden','true')
  if(detailSide){
   screen.dataset.stageFromLight=String(usesLightStage(before))
   screen.dataset.siteReveal=''
   refreshStageContrast(screen)
  }
  stage.replaceChildren(before,screen)
  const sweep=detailSide?revealHtmlProduct(screen,direction):sweepProduct(screen,direction)
  const retire=()=>{
   if(retireProductSweep!==retire)return
   retireProductSweep=null
   sweep?.cancel()
   clearOutlets(before)
   before.remove()
   delete screen.dataset.stageFromLight
   delete screen.dataset.stageMixed
   delete screen.dataset.siteReveal
   screen.dispatchEvent(new Event('detail-stage-ready'))
   const queued=pendingDetailStep
   pendingDetailStep=0
   if(queued)queueMicrotask(()=>{if(stage.lastElementChild===screen&&!screen.inert&&!drawerOpen)step(queued)})
  }
  retireProductSweep=retire
  if(sweep)void sweep.finished.then(retire,retire)
  else retire()
 }else{
  if(before&&side)clearOutlets(before)
  if(returnScene){
   returnScene.classList.add('shelf-flight-return-scene')
   returnScene.setAttribute('aria-hidden','true')
   Object.assign(returnScene.style,{left:returnBounds.left+'px',top:returnBounds.top+'px',
    width:returnBounds.width+'px',height:returnBounds.height+'px'})
   stage.replaceChildren(returnScene,screen)
  }else stage.replaceChildren(screen)
  if(view==='group'&&!live)startGroup(screen)
 }
 if (live && !playing && (view==='detail'||view==='combo')){
  rememberRecentView(sessionStorage,itemFor(i)?.sourceId)
  commerce?.prepareWishlist()
 }
 syncChrome(view,i)
 if(isProduct&&!detailSide&&!flight)enterProduct(screen)
 if(isContent)rise($('.content-heading',screen),'9px',0,220,0)
 if(isProduct){
  const single=(view==='detail'?detailIds:comboKeys()).length<=1
  for(const arrow of $$('.portrait .direction',screen))arrow.hidden=single
 }
 syncProducts()
 if(view==='home')activeTour=mountTour($('.home-collections',screen),scroll)
 else if(view==='shelf'){
  shelfEvents=mountShelf(screen)
  if(filters?.page>1&&!restoreShelfScroll)scroll=shelfEvents.topFor(filters.page)
  if(scroll==='legacy'){
   const card=$('.item [data-act=detail][data-id="0"]',screen)?.closest('.item')
   scroll=card?card.getBoundingClientRect().top-$('.shelf-grid',screen).getBoundingClientRect().top:0
  }
  }else{
  revealCards(screen)
  const active=$('.v43-section-nav [aria-current]',screen)
  if(active){
   const strip=active.parentElement
   function fadeEdges(){
    strip.classList.toggle('more-before',strip.scrollLeft>2)
    strip.classList.toggle('more-after',strip.scrollWidth-strip.clientWidth-strip.scrollLeft>2)
   }
   strip.addEventListener('scroll',fadeEdges,{passive:true})
   strip.scrollLeft+=active.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-active.offsetWidth)/2
   fadeEdges()
  }
 }
 const list=$('.combo-scroll',screen)
 if(list){window.scrollTo(0,0);list.scrollTop=scroll}
 else window.scrollTo({top:scroll,behavior:'instant'})
 // Back restores focus before measuring. Snap the card's focus pose for
 // this measurement so its normal hover transition cannot move the target.
 const returnPose=flight&&!opening?shelfFlightTarget(screen,flight)?.closest('.main-pack'):null
 const returnTransition=returnPose?.style.transition
 if(returnPose)returnPose.style.transition='none'
 if(!first&&!playing&&!drawerOpen&&!(shelfReturn&&focusReturnedCard(screen,shelfReturn))){
  const target=heroFocus?$(heroFocus,screen):directionalFocus?$(`.detail-switcher [data-act="${directionalFocus}"]:not([hidden])`,screen):null
  ;(target||stage).focus({preventScroll:true})
 }
 if(flight){
  const landingCard=returnPose?.closest('.shop-card')
  const clearLanding=()=>{
   landingCard?.removeAttribute('data-shelf-flight-landing')
   if(returnScene?.isConnected){clearOutlets(returnScene);returnScene.remove()}
  }
  const pinned=openingPin??pinShelfFlight(viewport,flight)
  if(returnScene)flight.source.pack.style.visibility='hidden'
  const targetPack=shelfFlightTarget(screen,flight)
  const targetArt=targetPack?.querySelector('.ground-art-window')??targetPack
  const savedVisibility=targetArt?.style.visibility
  const restorePrime=()=>{
   if(targetArt)targetArt.style.visibility=savedVisibility
   delete screen.dataset.shelfFlightPriming
   screen.style.removeProperty('--flight-under')
  }
  if(targetArt)targetArt.style.visibility='hidden'
  landingCard?.setAttribute('data-shelf-flight-landing','')
  if(opening&&flight.paint){screen.dataset.shelfFlightPriming='';screen.style.setProperty('--flight-under',flight.paint)}
  cancelShelfFlight=()=>{restorePrime();if(returnPose)returnPose.style.transition=returnTransition;pinned.ghost.remove();clearLanding()}
  const targetImage=targetPack?.matches('img')?targetPack:targetPack?.querySelector('img')
  if(targetImage)await withinBudget(decodeArtwork(targetImage).then(async ready=>{
   if(ready)await measureProductGround(targetImage)
   await nextTick()
   await nextTick()
  }),75,undefined)
  if(version!==revision)return
  restorePrime()
  const cancel=pinned.ghost.isConnected?playShelfFlight(pinned,screen,flight,headerEdge(),clearLanding,returnScene):undefined
  if(cancel){
   cancelShelfFlight=cancel
  }else{
   pendingDetailStep=0
   cancelShelfFlight=null
   pinned.ghost.remove()
   clearLanding()
   if(opening)enterProduct(screen)
  }
 }
 if(returnPose)returnPose.style.transition=returnTransition
 if(view==='shelf')shelfEvents.enter(from==='detail'?'restore':'open')
 if(view==='detail'){
  const artwork=$('.detail-stage .feature .pack:is(img), .detail-stage .feature .studio-pack img',screen)
  if(artwork){
   const studio=$('.detail-stage',screen)
   const waiting=!(artwork.complete&&artwork.naturalWidth)
   const warm=warmDetailPacks.get(supportDetailPack(currentId()))
   const bridge=detailSide&&waiting&&warm?.ready?bridgeDecodedArtwork(artwork,warm.image):undefined
   if(waiting&&!bridge)studio.dataset.stageArtPending=''
   void decodeArtwork(artwork).then(()=>{bridge?.();delete studio.dataset.stageArtPending})
   prepareDetailPack(currentId(),'low',artwork)
  }
  warmAdjacentDetail(screen)
 }
 if(view==='home')startHome(screen,first||from!=='home',first)
 if(pagePair)viewport.classList.remove('spatial-page-busy')
 activeTour?.reset()
 if(mode==='initial'&&tourPreset&&activeTour){
  const requested=activeTour
  // The last stop depends on the measured scroll range. Wait for the first
  // layout refresh before seeking so it survives a cold load on mobile.
  if(tourSample==='combo-cuoi'){
   const showLast=()=>requestAnimationFrame(()=>{
    if(activeTour!==requested)return
    refresh()
    requested.preview()
   })
   if(document.readyState==='complete')showLast()
   else window.addEventListener('load',showLast,{once:true})
  }else requested.preview()
 }
}
function stopReel(){
 if(!playing)return
 playing=false
 reelTimers.forEach(clearTimeout);reelTimers=[]
 viewport.classList.remove('playing')
 $$('.spotlight').forEach(el=>el.classList.remove('spotlight'))
 $('#topbar').getAnimations().forEach(a=>a.cancel())
 if(stage.lastElementChild.inert){
  revision++
  stage.lastElementChild.inert=false
 }
 stage.lastElementChild.getAnimations({subtree:true}).forEach(a=>a.cancel())
 linkTo(route.view,route.i,true,route.filters)
}
function playReel(){
 stopReel()
 if(drawerOpen)closeDrawer()
 retireShelfInput()
 playing=true
 viewport.classList.add('playing')
 const at=(ms,task)=>reelTimers.push(setTimeout(task,ms))
 go('home',0,'replay')
 at(2170,()=>go('shelf',0,'auto'))
 at(3810,()=>$('.item:nth-child(2)')?.classList.add('spotlight'))
 const products=catalogState==='demo'?[9,8]:collectionIds(0).slice(0,2)
 if(products[0]!==undefined)at(5120,()=>go('detail',products[0],'auto'))
 if(products[1]!==undefined)at(7310,()=>go('detail',products[1],'auto'))
 at(8570,()=>{
  if(route.view!=='detail')return
  leave('detail','home')
  animate($('#topbar'),[{transform:'none'},{transform:'translateY(-115%)'}],330,135,'ease-in','forwards')
 })
 at(9630,()=>{
  stopReel()
  linkTo('home',0,true)
  go('home',0,'replay')
 })
}
function openHash(initial=false,url=location){
 const raw=(live&&url.hash.startsWith('#claim=')?'nhan-the?'+new URLSearchParams({ma:new URLSearchParams(url.hash.slice(1)).get('claim')??''}):url.hash.slice(1).replace(/^\//,''))||
  (catalogState!=='demo'&&/\/(?:products|catalog)\/?$/.test(url.pathname)?'products'+url.search:'')
 const [hash,params]=raw.split('?')
 if(live){
  if(hash==='gian-hang'){stopReel();return go('partners',resolvePage(raw).i,initial?'initial':'history',initial?0:history.state?.partnersY??0)}
  const groupCheckout=readGroupCheckoutPath(hash)
  if(groupCheckout){
   const task=()=>native.openGroup(groupCheckout.code,{checkoutStep:groupCheckout.step})
   return initial?go('home',0,'initial').then(task):task()
  }
  const direct={'gio-hang':cart,'nhan-hang':checkout,'thanh-toan':checkout,'don-hang':()=>native.orders(undefined,params==='trang-thai=dang-xu-ly'?'active':'all'),
   'rao-vat':()=>showAds('all','',classifiedDestination('/'+raw)),
   'the-tra-truoc':()=>native.prepaid({focus:prepaidFocusFromSearch(params)}), 'nhan-the':()=>native.prepaid({claim:true,code:new URLSearchParams(params).get('ma')}),
   'tai-khoan':()=>native.account(),'so-dia-chi':()=>native.account('addresses'),'vi-voucher':()=>native.account('wallet',walletFocusFromSearch(params)),
   'ho-so':()=>native.account('profile'),'yeu-thich':()=>native.account('wishlist'),
   'phuong-thuc-thanh-toan':()=>native.account('payments'),
   'cai-dat-thong-bao':()=>native.account('notifications'),
   'gian-hang-cua-toi':()=>native.account('seller',sellerOrderFromSearch(params))}
  const task=direct[hash]??(hash.startsWith('don-hang/')?()=>native.orders(hash.split('/')[1],'all',hash.split('/')[2]==='mua-lai'):
   hash.startsWith('tham-gia/')?()=>native.openGroup(hash.split('/')[1]):null)
  if(hash==='nhan-the'&&params){
   writeStorefrontHistory(history.state,'','#nhan-the')
  }
  if(task)return initial?go('home',0,'initial').then(task):task()
  if(hash==='tinh-huong')return go('home',0,'initial').then(()=>demoOnly('Tình huống mẫu','tinh-huong'))
 }
 const from=remembered.get(history.state?.dopReturn)
 const back=returnEntry
 returnEntry=null
 if(!initial)searchReturn=from?.search||null
 if(back&&(routeHash(back.origin.view,back.origin.i,back.origin.filters)==='#'+raw||hashFor(back.origin.view,back.origin.i)==='#'+hash||(!hash&&back.origin.view==='home')||hash==='an-vat'&&back.origin.view==='shelf'||hash==='danh-muc'&&back.origin.view==='shelf')){
  stopReel()
  return go(back.origin.view,back.origin.i,'history',back.scroll,1,1,back.origin.filters).then(()=>restoreSearch(back.search))
 }
 if(hash==='nhom'){
  try{writeStorefrontHistory({},'','#dat-hang-nhom')}catch{}
  stopReel()
  return go('group',0,initial?'initial':'history')
 }
 if(['don-hang','nhan-hang','thanh-toan','tinh-huong','rao-vat','gian-hang','gio-hang','tham-gia','gop-mon','phan-hoi'].includes(hash)||hash.startsWith('don-hang/')){
  const receipt=hash.split('/')[1]
  const destination=receipt?'don-hang':hash
  stopReel()
  return go('home',0,initial?'initial':'history').then(()=>{
   const action={'phan-hoi':()=>receiveReply(params),'nhan-hang':()=>{cart();checkout()},'thanh-toan':()=>{cart();checkout()},'don-hang':()=>{orders();if(receipt)orderPage(state.orders.find(o=>o.id===receipt))},'tinh-huong':casesPanel,'rao-vat':showAds,'gian-hang':showStores,'gio-hang':cart,'tham-gia':()=>invited(params),'gop-mon':()=>receive(params)}
   try{writeStorefrontHistory({},'','#trang-chu')}catch{}
   action[destination]()
  })
 }
 stopReel()
 if(hash==='demo'){playReel();return}
 const {view,i,size,invalid}=resolvePage(raw)
 const scroll=hash==='an-vat'?'legacy':view==='home'&&!initial?history.state?.homeY||0:0
 const filters=view==='shelf'&&catalogState!=='demo'?readListFilters(Object.fromEntries(new URLSearchParams(params)),i):undefined
 return go(view,i,initial?'initial':'history',scroll,size,1,filters).then(()=>{
  if(invalid)notify('Quy cách không còn khả dụng. Đang hiển thị lựa chọn đầu tiên.')
 })
}
function step(d){
 if(route.view==='shop'||route.view==='group'||isContentView(route.view))return
 if(route.view==='shelf'){
  shelfCategory(d)
  return
 }
 if(route.view==='detail'){
  if(retireProductSweep){pendingDetailStep+=d;return}
  const next=adjacentProductId(detailIds,route.i,d)
  if(next!==undefined&&next!==route.i)stepDetail(next,Math.sign(d))
 }else if(route.view==='combo'){
  const keys=comboKeys(),index=keys.indexOf(route.i)
  if(keys.length>1)go('combo',keys[(index+keys.length+d)%keys.length],'push',0,1,d)
 }else go(route.view,1-route.i)
}



// A single Reka dialog is kept alive while moving between drawers.
const layers=createPanelHistory()
if(!Number.isSafeInteger(history.state?.dopPosition))writeStorefrontHistory(history.state,'')
let leavingGroupCheckout=false,groupPageScroll=null
let panelVersion=0,drawerOpen=false,drawerOpener=null,stepMotion=null
const copyState=reactive({status:'',fallback:''})
let sellerLeave=null, sellerHistoryPending=false
const browserPosition=()=>window.navigation?.currentEntry?.index
function registerSellerLeave(guard){
 const entry={...guard,url:location.href,state:history.state,position:browserPosition()}
 sellerLeave=entry
 return ()=>{if(sellerLeave===entry)sellerLeave=null}
}
// Buttons, links and drawer dismissal use the same leave decision. Don't
// invalidate the active panel or change its history until the user agrees.
function deferSellerExit(resume){
 const guard=sellerLeave
 const decision=guard?.confirm()??true
 if(decision===true)return false
 if(decision!==false)void decision.then(leave=>{
  if(!leave||sellerLeave!==guard)return
  guard.discard()
  return resume()
 })
 return true
}
function restoreSellerEntry(guard){
 const current=browserPosition(), position=history.state?.dopPosition
 const delta=Number.isSafeInteger(current)&&Number.isSafeInteger(guard.position)
  ?guard.position-current
  :Number.isSafeInteger(position)&&Number.isSafeInteger(guard.state?.dopPosition)
   ?guard.state.dopPosition-position:0
 if(delta)history.go(delta)
 // A manually typed hash or an entry from an old build can lack a position.
 // Preserve the draft and its URL even when there is no safe delta to replay.
 else if(location.href!==guard.url)history.replaceState(guard.state,'',guard.url)
}
function deferSellerHistory(resume){
 const guard=sellerLeave
 if(!guard)return false
 if(location.href===guard.url&&history.state?.dopPosition===guard.state?.dopPosition)return true
 if(sellerHistoryPending)return true
 const decision=guard.confirm()
 if(decision===true)return false
 sellerHistoryPending=true
 void Promise.resolve(decision).then(leave=>{
  sellerHistoryPending=false
  if(sellerLeave!==guard)return
  if(location.href===guard.url&&history.state?.dopPosition===guard.state?.dopPosition)return
  if(!leave){restoreSellerEntry(guard);return}
  guard.discard()
  resume()
 })
 return true
}
function closeDrawer(fromHistory=false,keepNative=false){
 if(deferSellerExit(()=>closeDrawer(fromHistory,keepNative)))return
 if(live&&!keepNative)native.invalidate()
 if(!drawerOpen||submission)return
 captureDraft()
 drawerOpen=false
 chrome.panel=''
 stepMotion?.cancel();stepMotion=null
 if(!fromHistory)layers.close()
 render(null,drawer)
 const opener=drawerOpener
 drawerOpener=null
 nextTick(()=>{
  if(!drawerOpen&&document.activeElement===document.body&&opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true})
 })
}
// Reuse one page shell for the room and checkout. Room history still participates
// in the layer stack so closing it returns to the catalog or menu it came from.
function clearGroupCheckoutPage(){
 leavingGroupCheckout=false
 if(groupCheckoutHost.hidden)return
 render(null,groupCheckoutHost)
 groupCheckoutHost.hidden=true
 viewport.hidden=false
 if(groupPageScroll){window.scrollTo(groupPageScroll.x,groupPageScroll.y);groupPageScroll=null}
}
function closeGroupRoomPage(){
 const entry=history.state?.dopPanel
 clearGroupCheckoutPage()
 native.invalidate()
 if(entry?.base===location.href){
  layers.detach()
  writeStorefrontHistory({},'','#trang-chu')
 }else layers.close()
 nextTick(()=>$('#stage',viewport)?.focus({preventScroll:true}))
}
function showGroupRoomPage(args){
 if(deferSellerExit(()=>showGroupRoomPage(args)))return
 const {code,title,body,foot,focus,preserve=false,review=false}=args
 retireShelfInput()
 const hash='tham-gia/'+code
 const keep=preserve&&Boolean($('[data-stage=room]',groupCheckoutHost))&&location.hash==='#'+hash
 const focused=keep?document.activeElement:null
 if(drawerOpen)closeDrawer(true,true)
 if(!layers.current&&location.hash==='#'+hash&&!layers.restoreRoom())writeStorefrontHistory({},'','#trang-chu')
 layers.enter('dialog',hash)
 if(review&&!isGroupReviewEntry(code))writeStorefrontHistory({...history.state,dopGroupReview:code},'')
 if(groupCheckoutHost.hidden)groupPageScroll={x:window.scrollX,y:window.scrollY}
 viewport.hidden=true
 groupCheckoutHost.hidden=false
 render(h(GroupCheckoutPage,{title,groupName:'Đặt hàng nhóm',room:true,backLabel:'Rời màn hình nhóm',onBack:closeGroupRoomPage},{
  default:()=>body,
  ...(foot?{footer:()=>foot}:{}),
 }),groupCheckoutHost)
 if(!keep){
  const contents=$('.group-page-body',groupCheckoutHost)
  if(contents)contents.scrollTop=0
 }
 if(focus||!keep||focused&&!focused.isConnected)
  ($(focus||'#group-page-title',groupCheckoutHost)||$('#group-page-title',groupCheckoutHost))?.focus({preventScroll:!focus})
}
function isGroupReviewEntry(code){
 return location.hash==='#tham-gia/'+code&&history.state?.dopGroupReview===code
}
function showGroupCheckoutPage(args){
 if(deferSellerExit(()=>showGroupCheckoutPage(args)))return
 const {code,step,groupName,title,body,foot,back,busy}=args
 retireShelfInput()
 const before=readGroupCheckoutPath(location.hash)
 const roomHash='#tham-gia/'+code
 const priorPanel=history.state?.dopPanel
 const roomBack=before?.code===code?history.state?.dopGroupCheckout?.roomBack===true:
  location.hash===roomHash&&priorPanel?.url===location.href
 if(drawerOpen)closeDrawer(true,true)
 // Mark the room entry beneath checkout so Back is a deliberate review, not a redirect loop.
 if(!before&&roomBack&&!isGroupReviewEntry(code))writeStorefrontHistory({...history.state,dopGroupReview:code},'')
 layers.detach()
 // One history entry per checkout. The in-page Back action changes payment to receiving
 // without creating a duplicate room entry. Browser Back returns to the quick cart.
 const target='#'+groupCheckoutPath(code,step)
 if(!before||location.hash!==target||history.state?.dopGroupCheckout?.roomBack!==roomBack){
  writeStorefrontHistory({dopGroupCheckout:{code,roomBack}},'',target,!before)
 }
 if(groupCheckoutHost.hidden)groupPageScroll={x:window.scrollX,y:window.scrollY}
 viewport.hidden=true
 groupCheckoutHost.hidden=false
 const Page=()=>h(GroupCheckoutPage,{title,groupName,backLabel:step==='payment'?'Quay lại nhận hàng':'Về giỏ nhóm',busy:busy?.value,onBack:back},{
  default:()=>body,
  ...(foot?{footer:()=>foot}:{}),
 })
 render(h(Page),groupCheckoutHost)
 const contents=$('.group-page-body',groupCheckoutHost)
 if(contents)contents.scrollTop=0
 $('#group-page-title',groupCheckoutHost)?.focus({preventScroll:true})
}
function leaveGroupCheckoutPage(code){
 const current=readGroupCheckoutPath(location.hash)
 if(leavingGroupCheckout)return
 if(current?.code===code&&history.state?.dopGroupCheckout?.roomBack){
  leavingGroupCheckout=true
  history.back()
  return
 }
 clearGroupCheckoutPage()
 // A direct deep link has no prior room; replace it before opening the room once.
 writeStorefrontHistory({},'',location.pathname+location.search)
 return native.openGroup(code,{review:true})
}

function panel(...args){
 if(deferSellerExit(()=>panel(...args)))return
 return drawPanel(...args)
}
function drawPanel(title,content=null,foot=null,back='',left=false,notice=false,
 {search=false,customer=false,focus='[data-drawer-title]',layer='dialog',orderId='',hash,nativePanel=false,preserve=false,headerAction='',menu=false,signature=false,presentation,localBack,localBackLabel}={}){
 retireShelfInput()
 if(live&&!nativePanel)native.invalidate()
 if(!groupCheckoutHost.hidden)clearGroupCheckoutPage()
 const page=taskRoutes[layer]
 if(!playing&&!demonstration)layers.enter(layer,hash??(layer==='cart'?'gio-hang':page&&page+(orderId?'/'+orderId:'')))
 const wasOpen=drawerOpen
 const keep=preserve&&wasOpen
 const focused=keep?document.activeElement:null
 const oldStep=Number($('#drawer [data-purchase-step]',drawer)?.dataset.purchaseStep)
 captureDraft()
 if(!wasOpen)drawerOpener=document.activeElement
 drawerOpen=true
 chrome.panel=headerAction||(['ads','stores'].includes(layer)?layer:/^(dat-hang-nhom|tham-gia\/)/.test(hash??'')?'group':'')
 if(!keep){
  undoAddition=null
  toast.hidden=true
  Object.assign(copyState,{status:'',fallback:''})
 }
 const key=keep?panelVersion:++panelVersion
 const purchaseStep=layer==='cart'&&!isGuest()?1:layer==='checkout'?2:layer==='payment'?3:undefined
 render(h(DrawerPanel,{initial:!wasOpen,page:(page||layer==='cart'||customer)?layer:undefined,customer,menu,signature:signature||search||['cart','checkout','payment','orders','ads','stores'].includes(layer)||['ads','stores'].includes(headerAction),purchaseStep,title,back,left,notice,search,busy:Boolean(submission),sample:Boolean(demonstration&&!submission),
  copy:copyState,version:key,presentation,localBack,localBackLabel,onClose:localBack??(()=>closeDrawer())},{
  default:()=>h(Fragment,{key},Array.isArray(content)?content:[content]),
  footer:()=>h(Fragment,{key},Array.isArray(foot)?foot:[foot]),
 }),drawer)
 if(keep){
  if(focused&&!focused.isConnected)$(focus,drawer)?.focus({preventScroll:true})
  return
 }
 const current=$('#drawer',drawer)
 if(current&&(!search||wasOpen))current.scrollTop=0
 if(current&&wasOpen)$('.dialog-content',current).scrollTop=0
 stepMotion?.cancel();stepMotion=null
 if(current&&oldStep&&purchaseStep&&oldStep!==purchaseStep&&!reduce.matches){
  stepMotion=$('.dialog-content',current).animate(
   [{transform:'translateX('+(purchaseStep>oldStep?16:-16)+'px)',opacity:.84},{transform:'none',opacity:1}],
   {duration:190,easing:'cubic-bezier(.2,.7,.3,1)'})
 }
 $(focus,drawer)?.focus({preventScroll:true})
}

function showMenu(){
 const signedIn=Boolean(commerce?.token())
 const sections=[
  ['D','Mua sắm',[['shelf','Sản phẩm',0],...shopSections.slice(1).map(([title],i)=>['shop-section',title,i+1])]],
  ['O','Tiện ích',[['group','Đặt hàng nhóm'],['ads','Rao vặt văn phòng'],
   ['stores','Gian hàng liên kết'],...(!live?[['updates','Thông báo']]:[]),['info','Giới thiệu & Hỏi đáp']]],
  ['P','Cá nhân',[['orders','Đơn của tôi'],['favorites','Yêu thích'],...(signedIn?
   [['account','Tài khoản'],['addresses','Sổ địa chỉ']]:[['login','Đăng nhập'],['register','Đăng ký']])]],
 ]
 const captions={ads:'Rao vặt',stores:'Gian hàng'}
 const icons={favorites:'heart',updates:'bell',orders:'orders',shelf:'grid',group:'people',ads:'board',stores:'store',info:'info',account:'person',addresses:'edit-name',login:'person',register:'edit'}
 const currentMenu=(action,id)=>{
  if(chrome.panel)return action===chrome.panel
  if(route.view==='home')return action==='home'
  if(route.view==='about')return action==='info'
  if(route.view==='partners')return action==='stores'
  if(route.view==='combo')return action==='shop-section'&&id===4
  const origin=route.view==='detail'?shopOrigin:route
  if(origin?.view==='shop')return action==='shop-section'&&id===origin.i
  if(origin?.view==='shelf'&&origin.i===newFilter)return action==='shop-section'&&id===1
  if(route.view==='shelf'||route.view==='detail')return action==='shelf'
  return action===route.view
 }
 const links=sections.map(([letter,heading,items],index)=>h('section',{
  class:'menu-section','data-brand-letter':letter,'aria-labelledby':'navigation-group-'+index,
 },[
  h('h3',{id:'navigation-group-'+index,class:'signature-title'},heading),
  h('div',items.map(([a,title,i])=>h('button',{
   type:'button','data-act':a,'data-id':i,title,'aria-label':title,
   'aria-current':currentMenu(a,i)?'page':undefined,
  },[glyph(a==='shop-section'?shopIcons[i]:icons[a]),h('span',captions[a]??(a==='shop-section'&&[2,3].includes(i)?shopSections[i][2]:title))]))),
 ]))
 const quick=[['home','Trang chủ','home-icon'],['find','Tìm món','search'],
  ['cart',chrome.group||groupMode()?'Giỏ hàng nhóm':'Giỏ hàng','cart',chrome.group||groupMode()?'Giỏ nhóm':undefined],['share','Chia sẻ','share'],
  ['demo','Xem chuyển động','play','Chuyển động']]
 const tools=quick.map(([a,label,icon,caption])=>h('button',{type:'button','data-act':a,'aria-label':label,title:label,
  'aria-current':currentMenu(a)?'page':undefined},[glyph(icon),h('span',caption??label)]))
 panel('Menu',h('nav',{class:'menu-list','aria-label':'Điều hướng DOP Mart'},links),h('nav',{class:'menu-tools','aria-label':'Truy cập nhanh'},tools),'',compactHeader.matches,false,{menu:true})
}
function itemAttributes(p){
 const percent=reduction(p)
 const statuses=itemStatus(p,bestSellers())
 const rows=[['Quy cách',p.unit],['Giá bán',money(p.price)]]
 if(p.brand)rows.unshift(['Thương hiệu',p.brand])
 if(percent)rows.push([p.parts?'Giá mua lẻ':'Giá gốc',money(p.originalPrice)],['Khuyến mãi','−'+percent+'%'])
 if(statuses.length)rows.push(['Trạng thái',statuses.join(' · ')])
 if(p.details?.length)rows.push(...p.details)
 return h('dl',{class:'product-attributes'},rows.map(([name,value])=>h('div',[h('dt',name),h('dd',value)])))
}
function showComboInfo(){
 const combo=comboByKey[route.i]
 panel(combo.name,stack([h(ComboBreakdown,{combo}),favoriteLink()]))
}
let searchReturn=null,returnEntry=null
const comboKeys=()=>searchReturn?.results?.includes(route.i)?searchReturn.results:(catalogState==='demo'||!comboByKey[route.i]?.sourceId?combos:browseCombos()).map(c=>c.key)
function restoreSearch(origin){
 searchReturn=null
 if(!origin)return
 if(origin.fromStores){
  showStores()
  if($('.dialog-content',drawer))$('.dialog-content',drawer).scrollTop=origin.y
  return
 }
 if(origin.rebuyOrderId){
  if(live)void native.orders(origin.rebuyOrderId,'all',true)
  return
 }
 searchModel.category=origin.cat;searchModel.query=origin.q;searchModel.source=parseSellerSource(origin.source)
 if(origin.saved)favorites();else searchPanel(origin.store,true)
 $('.dialog-content').scrollTop=origin.y
}
function backFromDetail(){
 if(searchReturn&&['detail','combo'].includes(searchReturn.view)){
  const target=searchReturn
  searchReturn=null
  linkTo(target.view,target.i,true)
  go(target.view,target.i,'history',target.scroll,target.size).then(()=>restoreSearch(target))
  return
 }
 const entry=remembered.get(history.state?.dopReturn)
 if(entry){
  if(!returnEntry){returnEntry=entry;history.back()}
  return
 }
 const origin=searchReturn||(route.view==='combo'?comboOrigin:shopOrigin)
 const to=origin||(route.view==='combo'?{view:'shop',i:4}:{view:'shelf',i:catalog[route.i].cat})
 const pending=searchReturn
 searchReturn=null
 linkTo(to.view,to.i,true,to.filters)
 return go(to.view,to.i,'history',to.scroll||0,1,1,to.filters).then(()=>restoreSearch(pending))
}

function showInfoProduct(){
 const id=currentId(),p=catalog[id]
 panel(p.name,stack([h(ItemPhoto,{item:id,detail:true,class:'detail-media'}),itemAttributes(p),h('p',p.desc),p.facts.length?facts(p):null,favoriteLink(),
  smallAction('share','Chia sẻ sản phẩm','case-entry',{},'share')]),
  h('div',{class:'price-action'},[h('div',[h('strong',{'aria-live':'polite'},money(p.price)),
   groupMode()?h('small','Đang chọn cho '+me().name):null]),iconAction('buy','Thêm vào giỏ','add-cart',{class:'solid'})]))
}
async function share(){
 const url=shareBase()+(route.view==='detail'&&isDemoSize(route.i)?variantHash(route.i,serve):location.hash)
 if(navigator.share&&/^https?:/.test(location.protocol)){
  try{await navigator.share({title:document.title,url});return}catch(e){if(e.name==='AbortError')return}
 }
 const label=isContentView(route.view)?contentRoutes[route.view].title:route.view==='group'?'Đặt hàng nhóm':route.view==='detail'||route.view==='combo'?itemFor(route.i).name:route.view==='shelf'?shelfLabel(route.i):route.view==='shop'?shopSections[route.i][0]:'Trang chủ'
 const shareText=label+(route.view==='detail'?' · '+catalog[currentId()].unit:'')+' · DOP Mart'+(/^https?:/.test(location.protocol)?'\n'+url:'\nGiờ nghỉ, chọn món gì?')
 panel('Chia sẻ',stack([h('h3',label),copyField(shareText,'Nội dung chia sẻ')]),
  iconAction('copy-share','Sao chép liên kết','copy',{class:'solid'}))
}

const copyField=(value,label)=>h('textarea',{class:'summary-copy','aria-label':label,readonly:true,value})
async function copyText(value){
 const key=panelVersion
 const room=$('#v43-invite-link',groupCheckoutHost)
 try{
  await navigator.clipboard.writeText(value)
  if(room?.isConnected)notify('Đã sao chép link mời')
  else if(drawerOpen&&key===panelVersion)copyState.status='Đã sao chép'
 }catch{
  if(room?.isConnected){room.focus();room.select();notify('Chọn Sao chép để lấy link mời');return}
  if(!drawerOpen||key!==panelVersion)return
  copyState.fallback=value
  copyState.status='Chọn và sao chép nội dung trên'
 }
}

const quick=reactive({message:'',undo:false})
function rememberSearch(){if(searchModel.query.trim()&&shop===null)state.recent=recentValue(state.recent,searchModel.query)}
function searchPanel(store=null,keep=false){
 Object.assign(quick,{message:'',undo:false})
 shop=store
 if(!keep)Object.assign(searchModel,{category:store===null&&route.filters&&route.i!==newFilter?route.i:0,query:store===null?route.filters?.query??'':'',source:store===null?parseSellerSource(route.filters?.source):'all'})
 panel(store===null?'Tìm món':stores[store].name,
  h(SearchDrawer,{store,search:searchModel,basket:basket(),recent:state.recent,onClearRecent:()=>{state.recent.splice(0);save()},team:live?'':me()?.name??'',onChange:()=>nextTick(syncSearchResults)}),
  [store===null&&route.filters&&catalogState==='ready'?uiAction('catalog-list-filters','Lọc danh mục','light'):null,
   h(SearchFooter,{feedback:quick,summary:()=>live?({count:chrome.count,net:null}):({count:sum(false),net:payable()})})],store===null?'':'stores',false,false,{search:true,focus:store===null&&!keep?'#query':undefined})
 syncSearchResults()
}
function showCatalogListFilters(){
 if(!route.filters||route.view!=='shelf'||catalogState!=='ready')return
 const current={...route.filters,query:searchModel.query.trim(),source:searchModel.source,page:1}
 const choices={
  quick:quickFilters,brand:[['','Tất cả thương hiệu'],...liveCatalogList(current).brands.map(b=>[b,b])],
  maxPrice:[['0','Mọi mức giá'],...catalogPriceOptions(current.maxPrice).map(n=>[String(n),'Đến '+money(n)])],
  sort:[['popular','Đề xuất'],['new','Mới về'],['price-asc','Giá thấp đến cao'],['price-desc','Giá cao đến thấp'],['discount-desc','Ưu đãi cao nhất']],
 }
 const labels={quick:'Trạng thái',brand:'Thương hiệu',maxPrice:'Mức giá',sort:'Sắp xếp'}
 const values={...current,maxPrice:String(current.maxPrice)}
 const selectFields=Object.entries(choices).map(([id,options])=>({name:id,label:labels[id],type:'select',required:true,options:options.map(x=>x[1])}))
 const initialValues={query:current.query,...Object.fromEntries(Object.entries(choices).map(([id,options])=>[id,options.find(x=>x[0]===values[id])?.[1]??options[0][1]]))}
 panel('Lọc danh mục',validated('shelf-list-filters',[
  {name:'query',label:'Từ khóa',placeholder:'Tên món hoặc thương hiệu',maxLength:120},...selectFields,
 ],result=>{
  const query=Object.fromEntries(Object.entries(choices).map(([id,options])=>[id,options.find(x=>x[1]===result[id])?.[0]??'']))
  const filters=readListFilters({...query,q:result.query,category:current.category,source:current.source})
  go('shelf',catalogShelf(filters),'push',0,1,1,filters)
 },{initialValues}),[uiAction('catalog-list-reset','Xóa bộ lọc','light'),submitAction('shelf-list-filters','Áp dụng')])
}
async function addLive(i,n,art,marketItem){
 if(!commerce||liveBusy)return false
 if(catalogState!=='ready'&&!marketItem){notify('Chưa kết nối được danh mục. Hãy tải lại.');return false}
 const panelAtStart=panelVersion
 const searching=drawerOpen&&!!$('#query',drawer)
 const sameSearch=()=>searching&&drawerOpen&&panelAtStart===panelVersion
 try{
  liveBusy=true
  cartWriteVersion++
  const p=marketItem??itemFor(i)
  if(searching){rememberSearch();quick.message='Đang thêm…';quick.undo=false}
  // Storefront parity: in group mode ("Đang mua cho nhóm") every add button fills the group basket;
  // otherwise browsing and searching affect the personal basket.
  if(native.shoppingForGroup()){
   const result=await native.addToGroupBasket(p,n)
   const text=result.ok?'Đã thêm '+n+' × '+p.name+' vào giỏ nhóm':result.message
   if(sameSearch())quick.message=result.ok?'':text
   else if(drawerOpen&&panelAtStart===panelVersion&&layers.current!=='cart')closeDrawer()
   if(result.ok)addedToCart(text,true,art)
   else if(!sameSearch())notify(text)
   return result.ok
  }
  const accountAtStart=commerce.token()
  liveCount=await commerce.add(p,n)
  if(commerce.token()===accountAtStart)native.recheckCartLine(p)
  chrome.count=liveCount
  const added='Đã thêm '+n+' × '+p.name
  if(sameSearch())quick.message=''
  // Cart and partner stations refresh in place; only the success feedback changes.
  else if(drawerOpen&&panelAtStart===panelVersion&&(layers.current==='cart'||layers.current==='stores')){if(layers.current==='cart')cart();else showStores()}
  else if(drawerOpen&&panelAtStart===panelVersion)closeDrawer()
  addedToCart(added,false,art)
  return true
 }catch(e){
  const message=e instanceof Error?e.message:'Chưa thêm được vào giỏ.'
  if(sameSearch())quick.message=message
  else notify(message)
  return false
 }
 finally{liveBusy=false}
}
function partnerDestination(){
 const account=commerce?.token(), group=native.shoppingForGroup(), code=chrome.groupMode?.code
 return ()=>commerce?.token()===account&&native.shoppingForGroup()===group&&(!group||chrome.groupMode?.code===code)
}
function addPartnerDish(dish,origin){
 return addLive(null,1,captureCartArt(origin),{
  sourceId:dish.id,unitKey:dish.unitId,unit:dish.unit,name:dish.name,price:dish.price,
  multiplier:dish.multiplier,onHand:dish.onHand,available:dish.available,defaultSale:dish.defaultSale,image:dish.image,
 })
}
function add(i,n=1,origin=null){
 const art=captureCartArt(origin)
 if(live)return addLive(i,n,art)
 if(!knownItem(String(i))||!Number.isInteger(n)||n<1)return
 if(isLocked())return notifyRole()
 const searching=drawerOpen&&!!$('#query',drawer)
 if(searching)rememberSearch()
 const items=basket(),before=items[i]||0,p=itemFor(i)
 if(before===99){
  if(searching){quick.message='Tối đa 99 phần mỗi món';quick.undo=false;return}
  if(drawerOpen)closeDrawer()
  undoAddition=null;notify('Tối đa 99 phần mỗi món','cart','Xem giỏ');return
 }
 const increment=Math.min(n,99-before)
 const failure=stockProblem(i,increment)
 if(failure)return explainStock(i,failure)
 priceNotice=null
 if(drawerOpen&&!searching)closeDrawer()
 items[i]=before+increment
 markGuestEdit()
 undoAddition={items,i,before}
 deletedLine=null
 save()
 if(searching){
  quick.message='';quick.undo=true
  nextTick(syncSearchResults)
 }
 const name=groupMode()?'Thêm cho '+me().name:'Đã thêm'
 addedToCart(name+' · '+(items[i]-before)+' × '+p.name,groupMode(),art)
}

function voucherOptions(inCart){
 return h(VoucherOptions,{subtotal:voucherSubtotal(),active:discount()?voucherCode():undefined,inCart,
  offers:vouchers.map(v=>({...v,expired:expiredCode(v)}))})
}
function cartVoucher(){
 const best=vouchers.filter(v=>!expiredCode(v)&&v.min<=voucherSubtotal()).sort((a,b)=>b.amount-a.amount)[0]
 const hint=discount()?'Đang dùng '+voucherCode():best?best.code+' · Giảm '+money(best.amount):'Nhập mã'
 return h('details',{class:['cart-voucher',discount()?'has-active':null]},[
  h('summary',[h('span',{class:'cart-voucher-lead'},[glyph('ticket'),h('span','Mã giảm giá')]),h('small',hint)]),
  voucherOptions(true),
  validated('apply-voucher',[voucherField(vouchers.map(v=>v.code))],
   data=>setVoucher(data.code.toUpperCase(),true),{compact:true},
   [iconAction(undefined,'Áp dụng mã','tick',{type:'submit',class:'solid'})]),
  h('p',{id:'voucher-message',role:'status'}),
 ])
}
let deletedLine=null,undoAddition=null

function cart(){
 if(live)return native.cart()
 if(submission)return
 const inTeam=Boolean(groupMode()),title=inTeam?'Giỏ hàng nhóm':'Giỏ hàng'
 const top=[
  inTeam?h('div',{class:'horizon'},[h('h3',state.group.name),iconAction('group','Quản lý nhóm','people')]):null,
  inTeam?h('p','Đang chọn cho '+me().name):null,
  deletedLine&&members().some(m=>m.items===deletedLine.items)
   ?h('div',{class:'undo-line',role:'status'},[h('span','Đã xóa '+deletedLine.n+' × '+itemFor(deletedLine.i).name),
    smallAction('undo-delete','Hoàn tác','')]):null,
 ]
 const notice=feedback()
 if(!sum()){
  panel(title,[h('div',{class:'cart-empty-stage'},[...top,notice,emptyState('cart','Giỏ hàng còn trống','Chọn món cho giờ nghỉ tiếp theo nhé.',[
   h('div',{class:'cart-empty-actions'},[
    isLocked()?uiAction('group','Quản lý nhóm'):uiAction('browse','Xem sản phẩm'),
    smallAction('orders','Đơn của tôi','case-entry',{},'orders'),
   ]),
  ])])],inTeam?uiAction('individual','Về giỏ cá nhân','light'):uiAction('group','Đặt hàng nhóm','light'),'',false,false,{layer:'cart'})
  return
 }
 const footer=[
  discount()?pair('Tạm tính',money(sum()),'price-row subtotal'):null,
  discount()?pair('Mã '+voucherCode(),'−'+money(discount()),'price-row subtotal'):null,
  notice,
  h('small',{class:'checkout-sample'},'Đơn thử · Không thu tiền'),
  h('div',{class:'price-row grand'},[h('span',['Tổng cộng',h('span',{class:'cart-total-count'},' · '+sum(false)+' món')]),h('strong',money(payable()))]),
  uiAction(isGuest()?'send-part':'checkout',isGuest()?'Gửi lựa chọn':'Tiếp tục','main',{disabled:Boolean(cartIssues().length)}),
 ]
 panel(title,[h('div',{class:'cart-layout'},[
  h('div',{class:'cart-main'},[...top,stockWarning(),h(CartLines,{members:members(),discount:discount(),team:inTeam,locked:isLocked()}),
   isLocked()?null:smallAction('more','Chọn thêm món','add-more',{},'plus'),
  ]),
  h('div',{class:'cart-side'},[
   isGuest()?h('p',{class:'help'},'Trưởng nhóm áp mã và chốt đơn sau khi nhận lựa chọn của bạn.'):cartVoucher(),
   h('div',{class:'cart-utilities'},[
    smallAction('orders','Đơn của tôi','case-entry',{},'orders'),
    inTeam?smallAction('copy-cart','Sao chép bảng chia tiền','case-entry',{},'copy'):smallAction('group','Đặt hàng nhóm','case-entry',{},'people'),
   ]),
  ]),
 ])
 ],footer,'',false,Boolean(notice),{layer:'cart'})
}
function markGuestEdit(){
 if(isGuest()){state.group.status='Đã chỉnh sửa · Chưa gửi';delete state.group.revision}
}
function changeLine(b){
 if(isLocked())return notifyRole()
 const previous=payable(),voucher=selectedVoucher()
 priceNotice=null
 const where=$('.dialog-content').scrollTop,i=b.dataset.id,items=members()[+b.dataset.member].items
 if(b.dataset.diff==='1'){
  const message=stockProblem(i,1)
  if(message){stockNotice=message;cart();return}
 }
 const quantityBefore=items[i]
 if(b.dataset.act==='remove'){
  deletedLine={items,i,n:items[i],code:voucherCode()};delete items[i]
 }else items[i]=Math.min(99,Math.max(1,items[i]+Number(b.dataset.diff)))
 if(quantityBefore!==items[i])markGuestEdit()
 save()
 if(voucher&&!voucherCode()){
  priceNotice={key:cartId(),code:voucher.code,items,i,quantityBefore,previous}
  deletedLine=null
 }
 cart()
 const body=$('.dialog-content')
 body.scrollTop=stockNotice||b.dataset.act==='remove'?0:where
 const equivalent=b.dataset.act==='remove'?$('[data-act=undo-delete]',body):$(`button[data-act="quantity"][data-member="${b.dataset.member}"][data-id="${i}"][data-diff="${b.dataset.diff}"]`,body)
 if(priceNotice)$('[data-act=undo-discount]',drawer)?.focus({preventScroll:true})
 else if(equivalent&&!equivalent.disabled)equivalent.focus({preventScroll:true})
}
function receipt(){
 const all=members().filter(m=>total(m.items))
 const shares=allocations(all,discount(),true)
 const texts=[],parts=[]
 if(groupMode())texts.push(state.group.name+' · DOP Mart')
 else texts.push('DOP Mart')
 all.forEach((m,k)=>{
  const b=shares[k]
  if(m.name){
   const explanation=discount()?` · ${money(b.subtotal)} − ${money(b.off)}`:''
   texts.push(m.name+explanation+' · Cần trả '+money(b.net))
   parts.push(pair(m.name+explanation,money(b.net)))
  }
  for(const [i,n] of Object.entries(m.items)){
   const p=itemFor(i),part=n+' × '+p.name+' ('+p.unit+')',cost=money(n*p.price)
   texts.push(part+' — '+cost)
   parts.push(pair(part,cost))
  }
 })
 if(discount()){
  const msg=(groupMode()?'Đã chia ưu đãi ':'Mã ')+voucherCode()
  texts.push(msg+' · −'+money(discount()))
  parts.push(pair(msg,'−'+money(discount()),'summary-line voucher-total'))
 }
 texts.push('Tổng cộng '+money(payable()))
 return {text:texts.join('\n'),markup:h('div',{class:'summary'},[h('h3',groupMode()?state.group.name:'Món đã chọn'),...parts]),price:money(payable())}
}

// Persist selections locally. Delivery details stay in this tab only.
const sessionReceipts=new Map()
const day=86400000
const localTime=t=>new Date(t).toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})
function feedback(){
 const v=priceNotice
 if(!v||v.key!==cartId()||!members().some(m=>m.items===v.items)||voucherCode())return null
 const diff=payable()-v.previous
 const min=vouchers.find(x=>x.code===v.code).min
 return h('div',{class:'voucher-removed',role:'alert'},[
  h('span','Đã gỡ '+v.code+' vì đơn dưới '+money(min)+'.'+(diff>0?' Tổng tăng '+money(diff)+'.':'')),
  smallAction('undo-discount','Hoàn tác','undo-add'),
 ])
}
function undoDiscount(){
 const v=priceNotice
 if(!v||v.key!==cartId()||isLocked()||!members().some(m=>m.items===v.items))return
 v.items[v.i]=v.quantityBefore
 priceNotice=null;deletedLine=null
 saveVoucher(v.code);cart()
}
function captureDraft(){
 const form=$('#checkout',drawer)
 if(!form?.dataset.owner)return
 cartDrafts.set(form.dataset.owner,Object.fromEntries(new FormData(form)))
}
drawer.addEventListener('input',captureDraft)
function supplierList(lines){
 const grouped=new Map()
 for(const [sku,n] of lines)for(const [part,multiplier] of (itemFor(sku).parts?stockUnits(itemFor(sku)):[[Number(sku),1]])){
  const p=catalog[part],name=stores[p.shop]?.name??'DOP Mart'
  if(!grouped.has(name))grouped.set(name,new Map())
  const record=grouped.get(name),label=p.name+' · '+p.amount
  record.set(label,(record.get(label)||0)+n*multiplier)
 }
 return [...grouped].map(([name,values])=>({name,rows:[...values].map(([label,n])=>n+' × '+label)}))
}

function services(list){
 return h('details',{class:'shops'},[h('summary',[glyph('store'),' '+list.length+' gian hàng · Giao chung một lần']),
  ...list.map(s=>h('div',[h('strong',s.name),...s.rows.map(text=>h('p',text))])),
  h('p','Nhận tại văn phòng · Miễn phí giao hàng'),
 ])
}
const selectedLines=()=>members().flatMap(m=>Object.entries(m.items))
function purchaseSummary(){
 return h(PurchaseSummary,{count:sum(false)},{default:()=>[receipt().markup,services(supplierList(selectedLines()))]})
}
function checkout(){
 if(live)return native.checkout()
 if(groupMode()&&state.group.queue?.length)return reviewPart(state.group,0)
 if(!sum()||cartIssues().length)return cart()
 if(isGuest())return sendPart()
 const draft=cartDrafts.get(cartId())||{}
 const savedName=draft.name??(groupMode()?state.group.members[0].name:'')
 const notice=checkoutNotice;checkoutNotice=''
 panel('Thông tin nhận hàng',[
  h('div',{class:'checkout-layout'},[
   h('section',{class:'stack delivery-info','aria-label':'Thông tin nhận hàng'},[
    notice?uiMessage(notice,'attention'):null,
    h('p',{class:'checkout-intro'},'Đơn thử · Dùng thông tin mẫu, không thu tiền.'),
    h(CheckoutForm,{places:state.places,onForget:place=>{state.places.splice(state.places.indexOf(place),1);save()},owner:cartId(),team:Boolean(groupMode()),draft:{name:savedName,office:draft.office||'',note:draft.note||'',remember:draft.remember},onValid:reviewPayment}),
    smallAction('drop-draft','Xóa thông tin đã nhập','muted-action'),
   ]),
   purchaseSummary(),
  ]),
 ],[h('div',{class:'price-row grand'},[h('span','Tổng cộng'),h('strong',money(payable()))]),submitAction('checkout','Đến thanh toán')],'cart',false,false,{layer:'checkout'})
}
function reviewPayment(){
 if(live)return native.payment()
 if(submission)return
 if(groupMode()&&state.group.queue?.length)return reviewPart(state.group,0)
 if(!sum()||cartIssues().length)return cart()
 if(isGuest())return sendPart()
 captureDraft()
 const draft=cartDrafts.get(cartId())||{}
 const {values,errors}=validateForm(checkoutFields(Boolean(groupMode())),draft)
 if(Object.keys(errors).length){
  if(layers.current==='payment'&&layers.parent==='checkout'){
   checkoutNotice='Kiểm tra lại thông tin nhận hàng trước khi thanh toán.'
   history.back()
   return
  }
  return checkout()
 }
 panel('Thanh toán',[
  h('div',{class:'checkout-layout'},[
   h('section',{class:'stack delivery-info payment-method','aria-label':'Thanh toán và nhận hàng'},[
    h('p',{class:'checkout-intro'},'Đơn thử · Không thu tiền.'),
    h('p',{class:'payment-choice'},[glyph('orders'),h('strong','Thanh toán khi nhận hàng')]),
    h('div',{class:'payment-delivery'},[
     h('h3','Thông tin nhận hàng'),
     h('p',values.name),h('p',values.office),values.note?h('p',values.note):null,
     smallAction('checkout-back','Sửa thông tin nhận hàng','muted-action'),
    ]),
   ]),
   purchaseSummary(),
  ]),
 ],[h('div',{class:'price-row grand'},[h('span','Tổng cộng'),h('strong',money(payable()))]),
  uiAction('confirm-order','Xác nhận đơn thử')],'checkout-back',false,false,{layer:'payment'})
}
function clearDraft(){
 const f=$('#checkout')
 if(f)delete f.dataset.owner
 cartDrafts.delete(cartId())
}
const progressLabels=['Đã nhận đơn','Đang chuẩn bị','Đang giao','Đã nhận hàng']
function splitSnapshot(){
 const all=members().filter(m=>total(m.items))
 const shares=allocations(all,discount(),true)
 return all.map((m,i)=>({who:m.name,net:shares[i].net,off:shares[i].off,lines:Object.entries(m.items).map(([id,n])=>({id,n,name:itemFor(id).name,unit:itemFor(id).unit,price:itemFor(id).price}))}))
}

function persistentBill(o){
 return h('div',{class:'summary'},[
  ...o.splits.flatMap(m=>[m.who?pair(m.who,money(m.net),'member-head'):null,
   ...m.lines.map(x=>pair(x.n+' × '+x.name+' · '+x.unit,money(x.n*x.price)))]),
  o.discount?pair('Mã '+o.code,'−'+money(o.discount)):null,
  h('div',{class:'price-row grand'},[h('b','Tổng cộng'),h('strong',money(o.net))]),
 ])
}
function submitOrder(){
 if(submission||!sum()||isGuest()||!$('#drawer[data-page=payment] [data-act=confirm-order]',drawer))return
 if(cartIssues().length)return cart()
 const draft=cartDrafts.get(cartId())||{}
 const checked=validateForm(checkoutFields(Boolean(groupMode())),draft)
 if(Object.keys(checked.errors).length)return checkout()
 const data=checked.values
 const shouldRemember=draft.remember==='on'
 const receiptId='DOP-'+makeId().slice(0,8).toUpperCase()
 const fail=scenario==='fail-order',unknown=scenario==='unknown'
 const pending={id:receiptId,owner:cartId()}
 submission=pending
 panel('Xác nhận đơn',h(LoadingState,{title:'Đang tạo đơn thử…',description:money(payable())+' · Thanh toán khi nhận'}),null,'',false,false,{layer:'payment'})
 setTimeout(()=>{
  if(submission!==pending)return
  submission=null
  if(fail||unknown)scenario=''
  if(fail){
   panel('Chưa tạo được đơn',emptyState('flask','Gửi đơn chưa thành công','Giỏ hàng và thông tin nhận hàng vẫn được giữ. Bạn có thể thử lại an toàn.'),
    [uiAction('retry-order','Thử lại'),uiAction('cart','Xem giỏ','light')],'retry-order',false,false,{layer:'payment'})
   return
  }
  if(pending.owner!==cartId()||cartIssues().length||!sum())return cart()
  if(state.orders.some(o=>o.id===receiptId))return orders()
  const current=receipt()
  const o={id:receiptId,created:Date.now(),phase:0,group:groupMode()?state.group.name:'',qty:sum(false),net:payable(),code:voucherCode(),discount:discount(),splits:splitSnapshot(),shops:supplierList(selectedLines())}
  const delivery=data.name+' · '+data.office+(data.note?' · '+data.note:'')
  const copy=o.id+' · Đơn thử\n'+current.text+'\nNgười nhận '+data.name+'\nNơi nhận '+data.office+(data.note?'\nGhi chú '+data.note:'')
  sessionReceipts.set(o.id,{delivery,copy})
  clearDraft()
  priceNotice=null;deletedLine=null;undoAddition=null;stockNotice=''
  for(const [id,n] of selectedLines())for(const k of getSku(id)){
   const pid=catalog[k].id
   state.ordered[pid]=(state.ordered[pid]||0)+n
  }
  state.orders.unshift(o)
  if(shouldRemember)state.places=recentValue(state.places,data.office,3)
  updateLog(o.id+' · '+progressLabels[0],o.id)
  if(groupMode()){
   const g=state.group
   renewSession(g,makeId())
   state.inGroup=false
  }else{state.personal={};state.voucher=''}
  save()
  if(unknown){
   panel('Kiểm tra đơn',emptyState('orders','Chưa nhận được phản hồi','Đừng gửi lại đơn. Hãy kiểm tra mã '+o.id+' trong Đơn của tôi.'),
    uiAction('resolve-order','Kiểm tra trạng thái','main',{'data-order':o.id}))
  }else orderPage(o,true)
 },540)
}

function orders(){
 if(live)return native.orders()
 const list=state.orders
 panel('Đơn của tôi',list.length?stack([
  h('p',{class:'help'},'Lịch sử đơn thử trên thiết bị này. Thông tin nhận hàng chỉ hiện trong phiên đang mở.'),
  h('div',list.map(o=>h('button',{type:'button',class:'history-row','data-act':'order','data-order':o.id},[
   h('span',[h('b',o.id),h('small',localTime(o.created)),h('small',(o.group||'Cá nhân')+' · '+o.qty+' món')]),
   h('span',[h('b',money(o.net)),h('small',o.phase<0?'Đã hủy':progressLabels[o.phase])]),
  ]))),
 ]):emptyState('orders','Chưa có đơn nào','Đơn thử của bạn sẽ xuất hiện ở đây sau khi xác nhận.'),
  uiAction('browse','Xem sản phẩm'),'menu',false,false,{layer:'orders'})
}
function orderPage(o,success=false){
 if(!o)return orders()
 const session=sessionReceipts.get(o.id)
 const cancelled=o.phase<0
 const orderAttrs={'data-order':o.id}
 const flow=cancelled?uiMessage('Đơn thử đã hủy. Không thu tiền.'):h('ol',{class:'progress','aria-label':'Tiến độ đơn thử'},
  progressLabels.map((p,i)=>h('li',{class:o.phase>=i?'done':undefined,'aria-current':o.phase===i?'step':undefined},p)))
 panel(success?'Đơn hàng mẫu':o.id,stack([
  success?h('div',{class:'success-icon'},[glyph('tick')]):null,success?h('h3','Đã tạo đơn thử'):null,
  h('div',[h('h3',success?o.id:cancelled?'Đã hủy':progressLabels[o.phase]),h('p',localTime(o.created)+' · '+(o.group||'Cá nhân'))]),
  success&&o.group?uiMessage('Đã chốt đơn nhóm. Bạn đang dùng giỏ cá nhân.'):null,
  !saved?uiMessage('Trình duyệt không lưu được đơn. Hãy sao chép trước khi rời trang.','attention'):null,
  flow,persistentBill(o),services(o.shops),session?h('p',session.delivery):null,
  h('p',{class:'help'},'Đơn thử · Thanh toán khi nhận. Không có giao dịch thực tế.'),
  !cancelled&&o.phase<3?smallAction('order-step','Mô phỏng bước tiếp theo','case-entry',orderAttrs,'play'):null,
  o.phase===0?smallAction('cancel-order','Hủy đơn thử','muted-action',orderAttrs):null,
  smallAction('reorder','Đặt lại','case-entry',orderAttrs,'cart'),
  success?uiAction('orders','Xem đơn của tôi','light'):null,
 ]),[success?uiAction('close','Hoàn tất'):uiAction('orders','Đơn của tôi'),
  !cancelled?iconAction('copy-receipt','Sao chép đơn','copy',{...orderAttrs,class:'ghost'}):null],success?'':'orders',false,false,{layer:'order',orderId:o.id})
}
function flowAction(action,b){
 const o=state.orders.find(item=>item.id===b.dataset.order)
 switch(action){
 case 'undo-discount':undoDiscount();break
 case 'orders':if(layers.parent==='orders')history.back();else orders();break
 case 'order':case 'resolve-order':orderPage(o);break
 case 'reorder':case 'repeat-confirm':{
  if(!o)return true
  const {quantities,notes}=reviewOrder(o,state.personal)
  for(const [id,n] of Object.entries(quantities)){
   const reason=stockProblem(id,n)
   if(reason){notes.push(reason);delete quantities[id]}
  }
  const count=total(quantities,false)
  if(action==='reorder'||!count){
   panel('Đặt lại',h(OrderReview,{quantities,notes}),[
    count?uiAction('repeat-confirm','Thêm vào giỏ · '+money(total(quantities)),'main',{'data-order':o.id}):null,
    uiAction('order','Quay lại đơn','light',{'data-order':o.id})])
   break
  }
  for(const [id,n] of Object.entries(quantities))state.personal[id]=(state.personal[id]||0)+n
  switchCart(false);break
 }
 case 'order-step':if(o&&o.phase>=0&&o.phase<3){o.phase++;updateLog(o.id+' · '+progressLabels[o.phase],o.id);save();orderPage(o)}break
 case 'cancel-order':if(o?.phase===0)panel('Hủy đơn thử',
  [h('h3','Hủy đơn '+o.id+'?'),h('p','Đơn này vẫn còn trong lịch sử với trạng thái đã hủy.')],
  [uiAction('confirm-cancel','Hủy đơn','main',{'data-order':o.id}),uiAction('order','Giữ đơn','light',{'data-order':o.id})]);break
 case 'confirm-cancel':
  if(o?.phase===0){
   o.phase=-1
   updateLog(o.id+' · Đã hủy',o.id)
   for(const m of o.splits)for(const x of m.lines)for(const item of getSku(x.id)){
    const pid=catalog[item].id;state.ordered[pid]=Math.max(0,(state.ordered[pid]||0)-x.n)
   }
   save();orderPage(o)
  }break
 case 'copy-receipt':if(o)copyText(sessionReceipts.get(o.id)?.copy||[o.id+' · Đơn thử',...o.splits.flatMap(m=>[m.who,...m.lines.map(x=>x.n+' × '+x.name+' '+x.unit)]),'Tổng '+money(o.net)].join('\n'));break
 case 'retry-order':checkoutNotice='Kiểm tra thông tin rồi xác nhận lại. Chưa có đơn nào được tạo.'
 case 'checkout-back':if(layers.current==='payment'&&layers.parent==='checkout')history.back();else checkout();break
 case 'confirm-order':submitOrder();break
 case 'drop-draft':clearDraft();checkout();break
 default:return groupAction(action,b)||adAction(action,b)||caseAction(action,b)
 }
 return true
}



function switchCart(group){
 if(group&&!state.group)return showGroup()
 state.inGroup=group
 deletedLine=priceNotice=undoAddition=null;stockNotice=''
 save();cart()
}
function notifyRole(){
 if(isGuest())return sendPart()
 showGroup()
}
// One on-device workspace per project. The selected group stays in the
// original slot, preserving carts created before multiple groups were added.
let creatingProject=false
const teamLabel=s=>s.trim().normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g,' ')
function projectArt(){
 // The onboarding illustration takes actual packshots in live mode.
 // No demo sprites are substituted when the catalog is empty or offline.
 const covers=catalogState==='demo'?[0,6,8]:collectionIds(0).filter(id=>catalog[id]?.sourceId&&catalog[id]?.image).slice(0,3)
 return `<div class="project-art" aria-hidden="true">
   ${covers.map((id,i)=>`<span class="project-pack ${['left-pack','right-pack','front-pack'][i]}">${art(id)}</span>`).join('')}
  </div>`
}
function projectEditor(){
 const hasTeam=!!state.group
 return `<div class="project-start">
  <div class="project-intro">
   ${hasTeam?'<button type="button" data-act="group" class="return-team"><span class="line-mark"></span>Quay lại</button>':''}
   <h1 class="signature-title signature-display">${hasTeam?'Tạo nhóm mới':'Đặt hàng nhóm'}</h1>
   <p>Chọn món trên cùng một máy hoặc mời đồng nghiệp qua liên kết. DOP Mart tự chia tiền sau ưu đãi.</p>
  </div>
  ${projectArt()}
  <div class="group-form-outlet"></div>
 </div>`
}
function groupPage(){
 if(!state.group||creatingProject)return projectEditor()
 const g=state.group,active=g.members[g.active]
 const gross=g.members.reduce((sum,m)=>sum+total(m.items),0)
 const eligible=g.members.reduce((sum,m)=>sum+voucherEligibleTotal(m.items),0)
 const offer=vouchers.find(v=>v.code===g.voucher&&v.min<=eligible&&!expiredCode(v))
 const reduction=Math.min(eligible,offer?.amount||0),bills=allocations(g.members,reduction,true)
 const picked=g.members.filter(m=>total(m.items,false)>0).length
 const roster=g.members.map((m,i)=>{
  const bill=bills[i],count=total(m.items,false)
  const products=Object.entries(m.items).map(([id,n])=>'<span class="product-lines">'+n+' × '+html(itemFor(id).name+(+id>=16?' '+itemFor(id).amount:''))+'</span>').join('')
  return `<li>
    <button class="team-person" type="button" data-act="choose" ${g.locked?"disabled":""} data-id="${i}" aria-pressed="${i===g.active}">
     <span class="initial" aria-hidden="true">${html(Array.from(m.name)[0].toLocaleUpperCase('vi'))}</span>
     <span class="person-text"><b>${html(m.name)}${i===0?'<small> (bạn)</small>':''}</b>
      <span class="orders">${count?products:'Chưa chọn món'}</span>
     </span>
     <span class="person-bill">${bill.off?`<del>${money(bill.subtotal)}</del>`:''}${count?money(bill.net):''}</span>
     <span class="team-check">${i===g.active?svg('tick'):''}</span>
    </button>
   </li>`
 }).join('')
 const n=g.members.reduce((sum,m)=>sum+total(m.items,false),0),name=html(active.name)
 const primary=g.queue?.length?btn('review-part','Duyệt '+g.queue.length+' phần đang chờ','main','data-id="0"'):g.locked?btn('group-cart','Xem giỏ đã khóa'):btn('shop-group','Chọn món cho '+name)
 const summary=`<div class="project-summary">
  ${reduction?`<div class="team-off"><span>Đã chia mã ${html(g.voucher)}</span><span>−${money(reduction)}</span></div>`:''}
  <button data-act="group-cart" class="open-group-cart">
    ${svg('cart')}<span>${g.guest?'Phần của tôi':'Giỏ nhóm'}${n?' · '+n+' món':''}</span><strong>${money(gross-reduction)}</strong>
  </button>
  ${primary}
  ${g.guest&&n?'<button data-act="send-part" class="team-send">Gửi lựa chọn</button>':''}
 </div>`
 return `<div class="project-board">
  <div class="team-heading">
   <p>${g.guest?'Thành viên':g.locked?'Giỏ nhóm đã khóa':'Đặt hàng nhóm'}</p>
   <div class="team-name">
    <h1><button type="button" data-act="teams" title="Chuyển nhóm hoặc tạo nhóm mới" aria-label="${html(g.name)} · Chuyển nhóm">${html(g.name)}${svg('select-team')}</button></h1>
    ${icon('team-options','Quản lý nhóm','dots','','team-settings')}
   </div>
  </div>
  <div class="team-roster">
   <div class="team-status"><h2>Thành viên</h2><span>${picked}/${g.members.length} có món</span></div>
   <ul aria-label="Thành viên">${roster}</ul>
   ${g.guest?'<p class="team-explain">Gửi lựa chọn cho trưởng nhóm duyệt. Các thay đổi trên máy của bạn không tự cập nhật vào giỏ chung.</p>':g.locked?'<p class="team-explain">Mở khóa để sửa món hoặc nhận thêm lựa chọn.</p>':'<div class="group-form-outlet"></div>'}
   <div class="team-secondary">
    ${g.guest?'':`${g.locked?'':`<button data-act="invite" aria-label="Mời bằng liên kết">${svg('link')}<span class="invite-wide">Mời bằng liên kết</span><span class="invite-short">Mời bạn</span></button>`}
     ${n||g.locked?`<button data-act="lock-team">${svg('lock')}${g.locked?'Mở khóa giỏ':'Khóa giỏ'}</button>`:''}`}
   <button class="personal-cart" data-act="individual">${svg('person')}Giỏ cá nhân</button></div>
  </div>
  <aside class="team-side" aria-label="Giỏ hàng nhóm">
    ${n?groupPacks(g):projectArt()}
    ${summary}
  </aside>
 </div>`
}
function groupPacks(g){
 const chosen=new Map()
 for(const m of g.members)for(const [id,n] of Object.entries(m.items))chosen.set(id,(chosen.get(id)||0)+n)
 const shown=[...chosen].slice(0,3)
 return `<button class="team-picks" data-act="group-cart" aria-label="Xem các món trong giỏ nhóm">
  ${shown.map(([id,n])=>`<span class="team-pick">${itemPhoto(id)}<span>${html(itemFor(id).name)}${n>1?' × '+n:''}</span></span>`).join('')}
  ${chosen.size>3?`<small>+${chosen.size-3} món khác</small>`:''}
 </button>`
}
function startGroup(screen){
 rise($('.project-intro,.team-heading',screen),'14px',0,360,0)
 rise($('#new-group,.team-roster',screen),'13px',65,355,0)
 rise($('.project-summary',screen),'8px',65,335,0)
 $$('.project-pack,.team-pick',screen).forEach((el,i)=>rise(el,'24px',80+i*55,460,1))
}
function mountGroupForm(screen,draft=''){
 for(const img of $$('.project-art img',screen)){
  const hide=()=>{img.hidden=true}
  if(img.complete&&!img.naturalWidth)hide()
  else img.addEventListener('error',hide,{once:true})
 }
 const heading=$('.team-heading',screen)
 if(heading&&state.group){
  const box=document.createElement('div')
  box.className='session-outlet';heading.append(box)
  render(h(TeamSession,{group:state.group}),box)
 }
 const outlet=$('.group-form-outlet',screen)
 if(!outlet)return
 if(!state.group||creatingProject){
  render(validated('new-group',[teamNameField([state.group,...state.otherGroups].filter(Boolean).map(g=>g.name)),
   memberField([],'Tên của bạn')],createGroup,{initialValues:{member:state.group?.members[0].name||''}},
   [submitAction('new-group','Tạo nhóm')]),outlet)
  return
 }
 const field={...memberField(state.group.members.map(m=>m.name),'Tên đồng nghiệp','Thêm đồng nghiệp'),hideLabel:true}
 render(validated('add-member',[field],data=>changeMember(data.member,state.group.members.length,true),
  {compact:true,fieldIds:{member:'teammate'},initialValues:{member:draft}},
  [iconAction(undefined,'Thêm đồng nghiệp','plus',{type:'submit',class:'solid'})]),outlet)
}
function redrawGroup(){
 if(route.view!=='group')return
 const screen=stage.lastElementChild
 const draft=$('#teammate',screen)?.value
 const previous=$('.group-form-outlet',screen)
 if(previous)render(null,previous)
 const session=$('.session-outlet',screen)
 if(session)render(null,session)
 screen.innerHTML='<div class="surface"></div>'+groupPage()
 mountGroupForm(screen,draft)
}
function showGroup(){
 if(live)return native.beginGroup()
 if(drawerOpen)closeDrawer()
 if(route.view!=='group')return go('group')
 creatingProject=false
 if(state.group&&!state.inGroup){state.inGroup=true;save()}
 redrawGroup()
 window.scrollTo(0,0)
}

function projectList(){
 const projects=[state.group,...state.otherGroups]
 panel('Nhóm của bạn',[h('div',{class:'team-choices'},projects.map((g,i)=>h('button',{
  type:'button','data-act':'change-team','data-id':i,'aria-pressed':i===0,
 },[h('span',[h('b',g.name),h('small',(g.guest?'Thành viên':g.members.length+' thành viên')+' · '+
  g.members.reduce((s,m)=>s+total(m.items,false),0)+' món')]),i===0?glyph('tick'):null]))),
 h('p',{class:'team-note'},'Mỗi nhóm có giỏ riêng trên trình duyệt này.')],uiAction('create-team','Tạo nhóm mới'))
}
function localInput(t){
 return t?new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16):''
}
function projectSettings(){
 const g=state.group
 if(!g)return
 if(g.guest||g.locked){
  const note=g.guest?'Chỉ trưởng nhóm có thể sửa danh sách thành viên.':'Mở khóa giỏ để sửa thông tin nhóm.'
  return panel('Quản lý nhóm',[h('h3',g.name),h('p',note)],g.guest?uiAction('end-group','Rời nhóm'):uiAction('lock-team','Mở khóa giỏ'),'group')
 }
 panel('Quản lý nhóm',[
  validated('rename-team',[teamNameField(state.otherGroups.map(team=>team.name)),{
   name:'deadline',label:'Giờ chốt đơn (tùy chọn)',type:'datetime-local',
   rules:[v=>v&&!(Date.parse(v)>Date.now())?'Chọn giờ chốt trong tương lai.':undefined]
  }],data=>{
   if(state.group!==g||isGuest()||isLocked())return
   g.name=data.name;g.deadline=Date.parse(data.deadline)||0;closeDrawer();save();notify('Đã lưu thay đổi')
  },{initialValues:{name:g.name,deadline:localInput(g.deadline)}}),
  h('h3',{class:'people-heading'},'Thành viên'),
  h('div',{class:'team-choices'},g.members.map((m,i)=>smallAction('edit-member',m.name+(i===0?' (bạn)':''),'',{'data-id':i},'edit-name'))),
  ...Object.entries(g.responses||{}).map(([who,v])=>smallAction('reply','Phản hồi cho '+v.name,'case-entry',{'data-who':who},'link')),
  smallAction('end-group','Kết thúc nhóm','end-project'),
 ],submitAction('rename-team','Lưu thay đổi'))
}
function editPerson(i){
 const g=state.group,m=g?.members[i]
 if(!m||g.guest||g.locked)return
 panel('Sửa thành viên',[
  validated('rename-person',[memberField(g.members.filter((_,index)=>index!==i).map(member=>member.name))],
   data=>{if(state.group===g)changeMember(data.member,i,false)},{initialValues:{member:m.name}}),
  i?smallAction('remove-person','Xóa khỏi nhóm','end-project',{'data-id':i}):null,
 ],submitAction('rename-person','Lưu thay đổi'),'team-options')
}
function activateProject(index){
 if($('#teammate'))$('#teammate').value=''
 if(index>0){
  const next=state.otherGroups.splice(index-1,1)[0]
  state.otherGroups.unshift(state.group)
  state.group=next
 }
 creatingProject=false
 state.inGroup=true
 deletedLine=undoAddition=priceNotice=null;stockNotice=''
 save()
 showGroup()
 if(route.view==='group')startGroup(stage.lastElementChild)
}


// Links carry only explicitly previewed choices, never a phone number or recipient details.
const shareBase=()=>/^https?:/.test(location.protocol)?location.origin+location.pathname:'https://dop-mart.nguyencuong169.chatgpt.site/'
const teamLink=(type,data)=>shareBase()+'#'+type+'?'+new URLSearchParams(data).toString()
const tokenOK=v=>/^[0-9a-f]{24}$/.test(v||'')

function linkSheet(title,link,description){
 panel(title,stack([h('p',description),copyField(link,'Liên kết'),
  h('span',{class:'help'},'Chỉ chia sẻ với đồng nghiệp có quyền truy cập DOP Mart. Người có liên kết có thể đọc nội dung bên trong.'),
 ]),uiAction('copy-share','Sao chép liên kết'),'group')
}
function groupError(text){
 panel('Đặt hàng nhóm',emptyState('people','Chưa thể tiếp tục',text),uiAction('group','Về nhóm'))
}
function invite(){
 const g=state.group
 if(!g||g.guest||g.locked||isLocked())return showGroup()
 if(!(g.until>Date.now())){g.until=Date.now()+day;save()}
 const expires=Math.min(g.until,g.deadline||Infinity)
 linkSheet('Mời đồng nghiệp',teamLink('tham-gia',{id:g.id,name:g.name,t:expires}),`Liên kết mời vào nhóm ${g.name} dùng đến ${localTime(expires)}. Mỗi người chọn món trên máy của mình rồi gửi lại liên kết. Bạn mở liên kết để duyệt từng phần trước khi khóa giỏ.`)
}
let joining=null,proposal=null
function invited(raw){
 const data=new URLSearchParams(raw),id=data.get('id'),name=data.get('name')?.trim(),until=Number(data.get('t'))
 if(!tokenOK(id)||!name||name.length>36||!Number.isSafeInteger(until)||until>Date.now()+day*2)return groupError('Liên kết mời không hợp lệ.')
 if(until<=Date.now())return groupError('Lời mời đã hết hạn. Hãy xin liên kết mới từ trưởng nhóm.')
 const existing=[state.group,...state.otherGroups].find(g=>g?.id===id)
 if(existing?.guest&&existing.until<until){
  existing.until=until
  existing.name=name
  save()
 }
 if(existing===state.group&&existing)return showGroup()
 const openProject=state.otherGroups.findIndex(g=>g.id===id)
 if(openProject>=0)return activateProject(openProject+1)

 joining={id,name,until}
 panel('Tham gia nhóm',stack([h('h3',name),h('p','Chọn món rồi gửi liên kết chứa tên và lựa chọn của bạn cho trưởng nhóm. Chỉ trưởng nhóm được chốt đơn.'),
  validated('join-team',[memberField([],'Tên của bạn','Tên để đồng nghiệp nhận ra bạn')],joinTeam),
  h('span',{class:'help'},'Mời đến '+localTime(until)+'. Các lựa chọn chỉ được gộp sau khi trưởng nhóm duyệt.'),
 ]),submitAction('join-team','Tham gia'))
}
function joinTeam(data){
 if(!joining||joining.until<=Date.now())return groupError('Lời mời không còn khả dụng.')
 if(state.group)state.otherGroups.unshift(state.group)
 state.group={...joining,guest:true,guestId:makeId(),active:0,members:[{name:data.member,items:{}}],voucher:''}
 joining=null;activateProject(0)
}
function sendPart(){
 if(!isGuest()||!sum())return showGroup()
 const g=state.group
 if(g.until<=Date.now())return groupError('Đã quá hạn gửi món. Hãy xin trưởng nhóm lời mời mới.')
 if(cartIssues().length)return cart()
 const selected=Object.entries(me().items).map(([id,n])=>id+':'+n).join(',')
 g.revision=Date.now();g.status='Đã tạo liên kết · Chờ phản hồi';save()
 linkSheet('Gửi lựa chọn',teamLink('gop-mon',{id:g.id,who:g.guestId,name:me().name,r:g.revision,items:selected}),`Gửi liên kết này cho trưởng nhóm ${g.name} trước ${localTime(g.until)}. Liên kết gồm tên ${me().name} và ${sum(false)} phần đã chọn, tạm tính ${money(sum())}. Lần gửi mới thay phần cũ sau khi được duyệt.`)
}
function receive(raw){
 const params=new URLSearchParams(raw),g=[state.group,...state.otherGroups].find(group=>group?.id===params.get('id')),who=params.get('who'),name=params.get('name')?.trim(),revision=Number(params.get('r'))
 proposal=null
 if(!g||g.guest||params.get('id')!==g.id)return groupError('Hãy mở trên thiết bị đã tạo nhóm, trước khi đơn được chốt.')
 if(g.locked)return groupError('Giỏ đang khóa. Mở khóa rồi mở lại liên kết nếu cần thêm món.')
 if(!g.until||g.until<Date.now()||g.deadline&&g.deadline<=Date.now())return groupError('Lời mời đã hết hạn.')
 if(!tokenOK(who)||!name||name.length>26||!Number.isSafeInteger(revision)||revision<=0||revision>g.until||revision>Date.now()+300000)return groupError('Liên kết lựa chọn không hợp lệ.')
 const old=g.members.find(m=>m.who===who)
 if(old&&old.revision>=revision)return groupError('Lựa chọn này đã được duyệt hoặc có phiên bản mới hơn.')
 if([...g.members,...g.queue||[]].some(m=>m.who!==who&&teamLabel(m.name)===teamLabel(name)))return groupError('Tên đã có trong nhóm. Hãy nhờ đồng nghiệp chọn tên khác.')
 const items={},valid=new Set([...Object.keys(catalog),...Object.keys(comboByKey)])
 for(const entry of (params.get('items')||'').split(',')){
  const pair=entry.split(':'),[id,n]=pair
  if(pair.length!==2||!valid.has(id)||!/^[1-9]\d?$/.test(n)||items[id])return groupError('Có món hoặc số lượng không hợp lệ. Hãy xin lại liên kết.')
  items[id]=Number(n)
 }
 const member={name,who,revision,items}
 if(!queuePart(g,member))return groupError('Đã nhận phần này hoặc đã có lựa chọn mới hơn.')
 updateLog(name+' · Chờ duyệt trong '+g.name,'group')
 save();reviewPart(g,g.queue.length-1)
}
function reviewPart(g,index){
 const member=g?.queue?.[index]
 if(!member)return groupError('Không còn phần chờ duyệt.')
 const {name,items,who}=member,old=g.members.find(m=>m.who===who)
 proposal={member,id:g.id}
 panel('Duyệt lựa chọn',stack([
  h('h3',name+' · '+g.name),
  h('p',old?'Lựa chọn này sẽ thay thế phần đã duyệt trước đó.':'Kiểm tra tên và món trước khi gộp vào đơn.'),
  ...Object.entries(items).map(([id,n])=>pair(n+' × '+titleOf(id)+' · '+itemFor(id).unit,money(itemFor(id).price*n))),
  h('div',{class:'price-row'},[h('b','Tạm tính'),h('strong',money(total(items)))]),
 ]),[uiAction('accept-part',old?'Cập nhật phần':'Thêm vào nhóm'),uiAction('decline-part','Yêu cầu sửa','light')])
}
function reply(g,who){
 const result=g?.responses?.[who]
 if(!result)return
 linkSheet('Phản hồi cho '+result.name,teamLink('phan-hoi',{id:g.id,who,r:result.revision,ok:result.accepted?'1':'0'}),
  (result.accepted?'Đã duyệt. ':'Đã yêu cầu sửa. ')+'Gửi liên kết cho người chọn món để họ cập nhật trạng thái trên máy của mình.')
}
function receiveReply(raw){
 const params=new URLSearchParams(raw),id=params.get('id')
 const all=[state.group,...state.otherGroups],index=all.findIndex(g=>g?.id===id),g=all[index]
 if(!g?.guest||g.guestId!==params.get('who')||!g.revision||Number(params.get('r'))!==g.revision||!['0','1'].includes(params.get('ok')))
  return groupError('Phản hồi không khớp với lựa chọn gần nhất trên thiết bị này.')
 g.status=params.get('ok')==='1'?'Đã được duyệt':'Cần sửa và gửi lại'
 updateLog(g.name+' · '+g.status,'group')
 activateProject(index)
}
function groupAction(action,b){
 const g=state.group,i=Number(b.dataset.id)
 switch(action){
 case 'invite':invite();break
 case 'send-part':sendPart();break
 case 'reply':reply(g,b.dataset.who);break
 case 'review-part':reviewPart(g,i);break
 case 'decline-part':case 'accept-part':{
  const owner=proposal&&[state.group,...state.otherGroups].find(group=>group?.id===proposal.id)
  const m=proposal?.member
  if(!owner||!m||!decidePart(owner,m,action==='accept-part'))return groupError('Không thể xử lý lựa chọn này.'),true
  if(owner!==g){
   state.otherGroups.splice(state.otherGroups.indexOf(owner),1)
   if(g)state.otherGroups.unshift(g)
   state.group=owner
  }
  proposal=null;state.inGroup=true;priceNotice=deletedLine=undoAddition=null
  updateLog(m.name+(action==='accept-part'?' · Đã duyệt':' · Đã yêu cầu sửa'),'group')
  save();reply(owner,m.who);break
 }
 case 'choose':
  if(!g||g.locked||!g.members[i])break
  g.active=i;state.inGroup=true;save()
  $('.team-person[aria-pressed=true]',stage)?.focus({preventScroll:true})
  $('#live').textContent='Đang chọn cho '+me().name
  break
 case 'shop-group':
  if(!g||g.locked)break
  state.inGroup=true;save();go('shelf',route.view==='shelf'?route.i:0);break
 case 'lock-team':
  if(!g||g.guest)break
  if(!g.locked&&g.queue?.length){reviewPart(g,0);break}
  if(g.locked&&g.deadline<=Date.now())g.deadline=0
  if(!g.locked&&!g.members.some(m=>total(m.items)))return groupError('Chọn ít nhất một món trước khi khóa giỏ.'),true
  g.locked=!g.locked;undoAddition=deletedLine=priceNotice=null;save();showGroup();break
 case 'remove-person':
  if(!g||g.guest||g.locked||!i||!g.members[i])break
  panel('Gỡ thành viên',h('h3','Gỡ '+g.members[i].name+' và các món đã chọn?'),
   [uiAction('remove-person-ok','Gỡ thành viên','main',{'data-id':i}),uiAction('group','Giữ lại','light')],'group');break
 case 'remove-person-ok':
  if(g&&!g.locked&&!g.guest&&i>0&&g.members[i]){g.members.splice(i,1);if(g.active===i)g.active=0;else if(g.active>i)g.active--;priceNotice=undoAddition=deletedLine=null;if(g.voucher&&g.members.reduce((a,m)=>a+total(m.items),0)<(vouchers.find(v=>v.code===g.voucher)?.min||0))g.voucher='';save();showGroup()}break
 case 'end-group':
  if(g)panel(g.guest?'Rời nhóm':'Kết thúc nhóm',[
   h('h3',g.guest?'Rời nhóm và xóa phần của bạn trên máy này?':'Xóa nhóm và các món đã chọn?'),
   h('p','Giỏ cá nhân được giữ nguyên.'+(g.guest?' Hãy báo cho trưởng nhóm nếu phần của bạn đã được duyệt.':'')),
  ],[uiAction('clear-group',g.guest?'Rời nhóm':'Kết thúc nhóm'),uiAction('group','Giữ lại','light')],'group');break
 case 'clear-group':
  if(g)cartDrafts.delete(g.id)
  state.group=state.otherGroups.shift()||null
  state.inGroup=!!state.group;priceNotice=deletedLine=undoAddition=null;stockNotice=''
  save();closeDrawer();showGroup()
  notify(state.group?'Đã chuyển sang '+state.group.name:'Đã chuyển về giỏ cá nhân')
  break
 default:return false
 }
 return true
}



let adTab='all'
if(!live)for(const p of state.posts)if(!p.id){p.id=makeId();p.created=Date.now();p.until=p.created+7*day}

function showAds(tab='all',message='',focus=null){
 adTab=tab
 if(live)return showLiveAds(tab,message,focus)
 const communitySource=samples
 const own=state.posts.map((post,i)=>({
  key:'own-'+(post.id||i),
  index:i,
  own:true,
  expired:post.until<=Date.now()||Boolean(post.ended),
  untilLabel:(post.until<=Date.now()||post.ended)?'Đã hết hạn':'Đến '+localTime(post.until),
  post,
 }))
 const other=communitySource
  .map((post,i)=>({
   key:'seed-'+i,
   index:i,
   own:false,
   expired:false,
   untilLabel:'Đang hiển thị',
   post,
  }))
  .filter(r=>!state.hiddenAds.includes(r.index))
 const entries=tab==='mine'?own:[...own.filter(r=>!r.expired),...other]
 panel('Rao vặt văn phòng',
  h(ClassifiedsPage,{
   tab,
   live,
   saved,
   message,
   ownCount:own.length,
   hiddenCount:state.hiddenAds.filter(idx=>idx<communitySource.length).length,
   entries,
   onSelectTab:value=>{
    showAds(value)
    nextTick(()=>$('[role=tab][aria-selected=true]',drawer)?.focus({preventScroll:true}))
   },
   onCopyContact:contact=>{
    void copyText(contact)
    notify('Đã sao chép thông tin liên hệ')
   },
  }),
  uiAction('publish',live?'Đăng tin mới':'Tạo tin mẫu'),
  '',false,false,{layer:'ads'})
}
function newAd(index=-1){
 if(live)return openLiveAdEditor(index===-1?null:findLiveAd(String(index)))
 const post=state.posts[index]
 const initialValues={type:adTypes[0],title:'',body:'',contact:'',...post}
 const saveLabel=post?'Lưu thay đổi':'Lưu tin mẫu'
 const feedback=reactive({error:'',label:saveLabel})
 const feedbackBody={setup:()=>()=>feedback.error?h('p',{class:'form-error',role:'alert'},feedback.error):null}
 const footer={setup:()=>()=>submitAction('new-ad',feedback.label)}
 panel(post?'Sửa tin của tôi':'Tạo tin mẫu',
  validated('new-ad',adFields,data=>{
   if(scenario==='ad-error'){
    scenario=''
    feedback.error='Chưa lưu được tin. Nội dung vẫn ở đây, hãy thử lại.'
    feedback.label='Thử lại'
    nextTick(()=>$('.form-error',drawer)?.scrollIntoView({block:'nearest'}))
    return
   }
   const clean=trimDraft({type:String(data.type||''),title:String(data.title||''),body:String(data.body||''),contact:String(data.contact||''),detail:String(data.detail||'')})
   if(!post)state.posts.unshift({...data,...clean,id:makeId(),created:Date.now(),until:Date.now()+day*7})
   else Object.assign(post,data,clean)
   save();showAds('mine',post?'Đã cập nhật tin.':'Đã tạo tin mẫu.')
  },{initialValues},[
   h('span',{class:'help'},'Dùng thông tin mẫu. Chỉ bạn mới thấy và sửa được tin trên thiết bị này.'),
   h(feedbackBody),
  ]),h(footer),'return-ads')

}
function reportAd(index){
 const communitySource=samples
 const post=communitySource[index]
 if(!post)return
 const fields=[{name:'reason',label:'Lý do',type:'select',options:reportReasons,required:true}]
 panel('Báo cáo tin mẫu',stack([h('h3',post.title),
  validated('report-ad',fields,()=>{
   if(!state.hiddenAds.includes(index))state.hiddenAds.push(index)
   save();showAds('all','Đã ẩn tin trên thiết bị này.')
  },{initialValues:{reason:reportReasons[0]}}),
  h('p','Thao tác này mô phỏng báo cáo và ẩn tin trên thiết bị của bạn.'),
 ]),submitAction('report-ad','Báo cáo và ẩn'),'ads')
}
function adAction(action,b){
 if(live)return liveAdAction(action,b)
 const i=Number(b.dataset.id),p=state.posts[i]
 switch(action){
 case 'my-ads':showAds('mine');break
 case 'return-ads':showAds(adTab);break
 case 'publish':newAd();break
 case 'edit-ad':if(p)newAd(i);break
 case 'delete-ad':
  if(p)panel('Xóa tin',[h('h3','Xóa tin “'+p.title+'”?'),h('p','Tin sẽ được gỡ khỏi bảng tin ngay sau khi xác nhận.')],
   [uiAction('confirm-delete','Xóa tin','main',{'data-id':i}),uiAction('return-ads','Giữ lại','light')],'return-ads');break
 case 'confirm-delete':
  if(p){state.posts.splice(i,1);save();showAds(adTab,'Đã xóa tin.')}break
 case 'renew-ad':case 'finish-ad':
  if(p){p.ended=action==='finish-ad';p.until=Date.now()+(p.ended?0:7*day);save();showAds('mine',p.ended?'Tin đã ẩn khỏi bảng tin.':'Đã đăng lại trong 7 ngày.')}break
 case 'report-ad':reportAd(i);break
 case 'show-hidden':state.hiddenAds=[];save();showAds('all','Đã hiện lại các tin đã ẩn.');break
 default:return false
 }
 return true
}


// The board's server snapshot is memory-only and scoped to the current customer.
// Only the open board polls; forms keep their draft and reviewed version.
const classifieds=live&&commerce?createClassifiedsApi(commerce):null
const board=reactive({status:'loading',error:'',message:'',busy:false,entries:[],mine:[],hiddenCount:0,tab:'all',focus:null,linkedPost:null,linkMessage:'',linkRetry:false})
let adPanelVersion=-1, adSession=null, adRead=0, adReading=false
const onAdBoard=()=>drawerOpen&&adPanelVersion===panelVersion&&layers.current==='ads'&&Boolean($('.v43-classifieds',drawer))
const onAdPanel=()=>drawerOpen&&adPanelVersion===panelVersion
function clearAdSnapshot(){
 ++adRead;adReading=false
 Object.assign(board,{entries:[],mine:[],hiddenCount:0,error:'',message:'',busy:false,status:'loading',focus:null,linkedPost:null,linkMessage:'',linkRetry:false})
}
function adSessionChanged(){
 const current=commerce?.token()??null
 if(current===adSession)return
 clearAdSnapshot();adSession=current
 if(onAdPanel())showLiveAds('all','',classifiedDestination('/'+location.hash.slice(1)))
}
async function refreshAds(){
 if(!onAdBoard()||board.busy||adReading||document.hidden)return
 const session=commerce?.token()??null
 if(session!==adSession){adSessionChanged();return}
 if(!session){board.status='guest';return}
 const version=++adRead;adReading=true
 if(board.status!=='ready'){board.status='loading';board.error=''}
 try{
  const focus=board.focus
  const [feed, linked]=await Promise.allSettled([classifieds.list(session),focus ? classifieds.detail(session,focus.postId) : null])
  if(version!==adRead||!onAdBoard()||session!==commerce.token())return
  const post=linked.status==='fulfilled'&&linked.value?.id===focus?.postId?linked.value:null
  const oldPost=board.linkedPost
  board.linkedPost=post
  const archived=post?.own&&(post.ended||post.expired)
  if(archived&&(!oldPost?.own||!(oldPost.ended||oldPost.expired)))board.tab='mine'
  board.linkMessage=focus&&!post?(linked.status==='rejected'&&linked.reason?.status===404
    ? unavailableClassified : 'Chưa mở được tin từ thông báo.'):''
  board.linkRetry=Boolean(board.linkMessage&&!(linked.status==='rejected'&&linked.reason?.status===404))
  if(feed.status==='fulfilled'){
   const result=feed.value
   if(focus&&(post||linked.status==='rejected'&&linked.reason?.status===404)){
    result.entries=result.entries.filter(row=>row.id!==focus.postId)
    if(!post)result.mine=result.mine.filter(row=>row.id!==focus.postId)
   }
   Object.assign(board,result,{status:'ready',error:''})
  }else if(post){
   // A failure of the catalogue of posts must not block an independently loaded notification target.
   Object.assign(board,{status:'ready',error:'Chưa tải được các tin khác trên bảng tin.'})
  }else{
   Object.assign(board,{entries:[],mine:[],hiddenCount:0,status:'error',error:feed.reason?.message||'Chưa tải được bảng tin.'})
  }
 }finally{if(version===adRead)adReading=false}
}
function showLiveAds(tab='all',message='',focus=null){
 clearAdSnapshot();adSession=commerce?.token()??null
 board.tab=tab;board.message=message;board.focus=focus;board.status=adSession?'loading':'guest'
 const row=post=>({
  key:post.id,index:post.id,own:post.own,expired:post.expired,
  untilLabel:post.ended?'Đã kết thúc':post.expired?'Đã hết hạn':'Đến '+localTime(post.until),post,
 })
 const entries=()=> {
  const post=board.linkedPost
  const mine=board.tab==='mine'
  const rows=mine?board.mine:board.entries
  if(!post)return rows.map(row)
  const archived=post.own&&(post.ended||post.expired)
  if(archived!==mine)return (archived?rows.filter(item=>item.id!==post.id):rows).map(row)
  return [post,...rows.filter(item=>item.id!==post.id)].map(row)
 }
 const View={setup:()=>()=>h(ClassifiedsPage,{tab:board.tab,live:true,saved:true,status:board.status,error:board.error,
  message:board.message,linkedTarget:board.focus,linkedMessage:board.linkMessage,linkedRetry:board.linkRetry,busy:board.busy,ownCount:board.mine.length,hiddenCount:board.hiddenCount,entries:entries(),imageBase:commerce.sellerBase,
  onSelectTab:value=>{board.tab=adTab=value;board.message=''},
  onCopyContact:contact=>{void copyText(contact);notify('Đã sao chép thông tin liên hệ')},
  // Social layer: each call is tied to the session that opened the board.
  onLike:(post,kind)=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.like(s,post.id,kind)},
  onReactors:post=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.reactors(s,post.id).then(r=>r.reactions)},
  onLoadComments:(id,focus)=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.comments(s,id,focus).then(r=>r.comments)},
  onAddComment:(id,body,parentId,mentionRefs)=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.comment(s,id,body,parentId,mentionRefs)},
  onLikeComment:(id,commentId)=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.likeComment(s,id,commentId)},
  onRemoveComment:(id,commentId)=>{const s=adSession;if(!s||s!==commerce.token())return Promise.reject(Error('Phiên đăng nhập đã thay đổi.'));return classifieds.removeComment(s,id,commentId)},
 })}
 // The publish button lives in the page heading, like the other content pages.
 panel('Rao vặt văn phòng',h(View),null,'',false,false,{layer:'ads',presentation:'page',hash:focus?'rao-vat?post='+focus.postId+(focus.commentId?'&comment='+focus.commentId:''):undefined})
 adPanelVersion=panelVersion
 nextTick(()=>void refreshAds())
}
const findLiveAd=id=>[...board.mine,...board.entries].find(row=>row.id===id)??(board.linkedPost?.id===id?board.linkedPost:null)
function startAdDialog(title,content,foot,back='return-ads'){
 ++adRead;adReading=false
 panel(title,content,foot,back,false,false,{headerAction:'ads'})
 adPanelVersion=panelVersion
 return {session:adSession,version:panelVersion}
}
function stillAdDialog(ctx){return onAdPanel()&&panelVersion===ctx.version&&commerce.token()===ctx.session}
// Photo picker for the ad form. Picks upload after the ad is saved; a failed photo never loses the ad.
function adPhotoPicker(post,locked=()=>false){
 const state=reactive({kept:[...(post?.images||[])],removed:[],shots:[],error:''})
 const visible=()=>[
  ...state.kept.filter(i=>!state.removed.includes(i.id)).map(i=>({key:i.id,src:commerce.sellerBase+i.url,kept:true})),
  ...state.shots.map(s=>({key:s.key,src:s.preview,kept:false})),
 ]
 const release=()=>{for(const s of state.shots)URL.revokeObjectURL(s.preview);state.shots=[]}
 let input
 const pick=event=>{
  if(locked())return
  state.error=''
  for(const file of Array.from(event.target.files||[])){
   if(visible().length>=CLASSIFIED_IMAGE_MAX){state.error='Mỗi tin tối đa '+CLASSIFIED_IMAGE_MAX+' ảnh.';break}
   const problem=imageProblem(file)
   if(problem){state.error=problem;continue}
   state.shots.push({key:file.name+'-'+file.size+'-'+Date.now()+'-'+state.shots.length,file,preview:URL.createObjectURL(file)})
  }
  event.target.value=''
 }
 const drop=item=>{
  if(locked())return
  state.error=''
  if(item.kept)state.removed.push(item.key)
  else{const shot=state.shots.find(s=>s.key===item.key);if(shot)URL.revokeObjectURL(shot.preview);state.shots=state.shots.filter(s=>s.key!==item.key)}
 }
 const View={setup:()=>()=>h('div',{class:'ad-photos'},[
  h('span',{class:'ad-photos-label'},'Ảnh (không bắt buộc, tối đa '+CLASSIFIED_IMAGE_MAX+')'),
  h('ul',{class:'ad-thumbs'},[
   ...visible().map((item,i)=>h('li',{key:item.key,class:'ad-thumb'},[
    h('img',{src:item.src,alt:'Ảnh '+(i+1)}),
    h('button',{type:'button',class:'ad-thumb-x','aria-label':'Bỏ ảnh '+(i+1),disabled:locked(),onClick:()=>drop(item)},'×'),
   ])),
   visible().length<CLASSIFIED_IMAGE_MAX?h('li',{key:'add'},h('button',{type:'button',class:'ad-thumb ad-thumb-add',disabled:locked(),onClick:()=>input?.click()},'+ Thêm ảnh')):null,
  ]),
  h('input',{type:'file',hidden:true,multiple:true,accept:'image/jpeg,image/png,image/webp','aria-label':'Chọn ảnh',ref:el=>{input=el},onChange:pick}),
  state.error?h('p',{class:'form-error',role:'alert'},state.error):null,
 ])}
 // Applies the changes to a saved ad and returns how many photos failed.
 async function sync(session,id,progress){
  let failed=0
  const total=state.shots.length
  for(const [n,shot] of state.shots.entries()){
   progress('Đang tải ảnh '+(n+1)+'/'+total+'…')
   try{await classifieds.addImage(session,id,await prepareImage(shot.file),state.removed[n])}catch{failed++}
  }
  const extraRemovals=state.removed.slice(total)
  if(failed)failed+=extraRemovals.length
  else for(const imageId of extraRemovals)await classifieds.removeImage(session,id,imageId).catch(()=>{failed++})
  return failed
 }
 function rebase(images){
  state.kept=[...(images||[])]
  state.removed=state.removed.filter(id=>state.kept.some(image=>image.id===id))
 }
 return {View,sync,release,rebase,count:()=>visible().length,dirty:()=>state.shots.length>0||state.removed.length>0}
}
function openLiveAdEditor(post){
 if(!adSession||adSession!==commerce.token()||post&&(!post.own||post.ended||post.expired||post.until&&post.until<=Date.now()))return
 const requestId=makeId()
 const feedback=reactive({busy:false,error:'',step:'',conflict:false,latest:null,loadingLatest:false})
 const photos=adPhotoPicker(post,()=>feedback.busy)
 let current=post,ctx,conflictArea
 const focusConflict=()=>nextTick(()=>{
  if(stillAdDialog(ctx))conflictArea?.focus()
 })
 const loadLatest=async()=>{
  if(!current||feedback.loadingLatest||!stillAdDialog(ctx))return
  feedback.loadingLatest=true
  feedback.error=''
  try{
   const latest=await classifieds.detail(ctx.session,current.id)
   if(!stillAdDialog(ctx))return
   if(!latest.own||latest.ended||latest.expired){
    showFormError(feedback,'Tin không còn mở để sửa. Bản nháp vẫn ở đây.')
    return
   }
   feedback.latest=latest
   focusConflict()
  }catch{if(stillAdDialog(ctx))showFormError(feedback,'Chưa tải được bản mới. Bản nháp vẫn ở đây.')}
  finally{feedback.loadingLatest=false}
 }
 const continueWithDraft=()=>{
  if(!feedback.latest||!stillAdDialog(ctx))return
  current=feedback.latest
  photos.rebase(current.images)
  feedback.latest=null
  feedback.conflict=false
  feedback.error=''
  nextTick(()=>{if(stillAdDialog(ctx))$('#new-ad [name=title]',drawer)?.focus()})
 }
 const ErrorView={setup:()=>()=>h(Fragment,null,[
  feedback.conflict?h('section',{ref:el=>{conflictArea=el},tabindex:-1,'aria-label':'Đối chiếu bản mới'},[
   h('p',{class:'form-error',role:'alert'},'Tin đã thay đổi ở phiên khác. Bản nháp của bạn vẫn ở đây.'),
   feedback.latest?h('div',{class:'help'},[
    h('strong','Bản đang đăng: '+feedback.latest.title),
    h('p',feedback.latest.body),
    h('p',[feedback.latest.type,feedback.latest.detail||'Không có chi tiết',feedback.latest.contact].join(' · ')),
    h('p','Đối chiếu xong, tiếp tục chỉnh bản nháp. Khi bấm Lưu thay đổi, nội dung trong form sẽ thay bản đang đăng.'),
    h('button',{type:'button',class:'btn light',onClick:continueWithDraft},'Tiếp tục với bản nháp'),
   ]):h('button',{type:'button',class:'btn light',disabled:feedback.loadingLatest,onClick:loadLatest},feedback.loadingLatest?'Đang tải…':'Tải bản mới để đối chiếu'),
  ]):null,
  feedback.error?h('p',{class:'form-error',role:'alert'},feedback.error):null,
 ])}
 const label=post?'Lưu thay đổi':'Đăng tin lên bảng'
 const Footer={setup:()=>()=>submitAction('new-ad',feedback.busy?(feedback.step||'Đang lưu…'):label,feedback.busy||feedback.conflict)}
 const form=validated('new-ad',adFields,async data=>{
  if(feedback.busy||feedback.conflict||!stillAdDialog(ctx))return
  if(photos.count()>CLASSIFIED_IMAGE_MAX){
   showFormError(feedback,'Tin đã có thêm ảnh. Chọn lại để còn tối đa '+CLASSIFIED_IMAGE_MAX+' ảnh.')
   return
  }
  // The shared rules already refused invalid drafts; trimming also drops the detail line a chuyên mục does not use and fills Nhắn trong bình luận for social posts.
  const payload=trimDraft({type:String(data.type||''),title:String(data.title||''),body:String(data.body||''),contact:String(data.contact||''),detail:String(data.detail||'')})
  feedback.busy=true;feedback.error=''
  try{
   const saved=current||await classifieds.create(ctx.session,payload,requestId)
   if(current)await classifieds.edit(ctx.session,current.id,current.version,payload)
   const failed=photos.dirty()?await photos.sync(ctx.session,saved.id,text=>{feedback.step=text}):0
   photos.release()
   if(stillAdDialog(ctx))showAds('mine',failed?'Đã lưu tin, nhưng '+failed+' ảnh chưa cập nhật được. Bấm Sửa để thử lại.':post?'Đã cập nhật tin.':'Đã đăng tin lên bảng tin văn phòng.')
  }catch(e){
   if(stillAdDialog(ctx)){
    if(current&&(e?.status===409||e?.status===404)){
     feedback.conflict=true
     feedback.latest=null
     if(e.status===404)feedback.error='Không tìm thấy tin để lưu. Bản nháp vẫn ở đây.'
     focusConflict()
    }else showFormError(feedback,e.message+' Nội dung vẫn ở đây.')
   }
  }finally{feedback.busy=false;feedback.step=''}
 },{initialValues:{type:adTypes[0],title:'',body:'',contact:'',...post,detail:post?.detail??''}},[
  h(photos.View),h('span',{class:'help'},'Tin hiển thị trong 7 ngày; bạn có thể sửa hoặc kết thúc bất cứ lúc nào.'),h(ErrorView)
 ])
 ctx=startAdDialog(post?'Sửa tin của tôi':'Đăng tin rao vặt',form,h(Footer))
 if(!post)void commerce.account('/profile').then(profile=>{
  if(!stillAdDialog(ctx))return
  const input=$('#new-ad [name=contact]',drawer)
  if(input&&!input.value.trim()&&profile?.name){
   input.value=[profile.name,profile.phone].filter(Boolean).join(' · ').slice(0,85)
   input.dispatchEvent(new Event('input',{bubbles:true}))
  }
 }).catch(()=>{})
}
function openLiveReport(post){
 if(!post||post.own||post.expired)return
 const feedback=reactive({busy:false,error:''})
 const ErrorView={setup:()=>()=>feedback.error?h('p',{class:'form-error',role:'alert'},feedback.error):null}
 const Footer={setup:()=>()=>submitAction('report-ad',feedback.busy?'Đang gửi…':'Báo cáo và ẩn',feedback.busy)}
 let ctx
 const form=validated('report-ad',[{name:'reason',label:'Lý do',type:'select',options:reportReasons,required:true}],async values=>{
  if(feedback.busy||!stillAdDialog(ctx))return
  feedback.busy=true;feedback.error=''
  try{
   await classifieds.report(ctx.session,post.id,values.reason)
   if(stillAdDialog(ctx))showAds('all','Đã gửi báo cáo và ẩn tin khỏi bảng tin của bạn.')
  }catch(e){if(stillAdDialog(ctx))showFormError(feedback,e.message)}
  finally{feedback.busy=false}
 },{initialValues:{reason:reportReasons[0]}})
 ctx=startAdDialog('Báo cáo & ẩn tin rao',stack([h('h3',post.title),form,
  h('p','Báo cáo được lưu trên hệ thống; tin chỉ ẩn đối với tài khoản của bạn.'),h(ErrorView)
 ]),h(Footer))
}
async function changeLiveAd(post,action,ctx,feedback=board){
 if(feedback.busy||!stillAdDialog(ctx))return
 ++adRead;adReading=false;feedback.busy=true;feedback.error=''
 try{
  if(action==='restore')await classifieds.restore(ctx.session)
  else await classifieds.change(ctx.session,post.id,post.version,action)
  if(stillAdDialog(ctx))showAds(action==='restore'?'all':'mine',({
   delete:'Đã xóa tin.',finish:'Tin đã ẩn khỏi bảng tin.',renew:'Đã đăng lại trong 7 ngày.',restore:'Đã hiện lại các tin đã ẩn.'
  })[action])
 }catch(e){
  if(stillAdDialog(ctx))showFormError(feedback,e.message+' Hãy quay lại bảng tin hoặc tải lại để kiểm tra.')
 }finally{feedback.busy=false}
}
function liveAdAction(action,b){
 if(action==='ads-login'){const focus=board.focus;native.requireUser(()=>showAds('all','',focus));return true}
 if(action==='ads-retry'&&onAdBoard()){void refreshAds();return true}
 if(action==='return-ads'||action==='my-ads'||action==='ads-retry'){
  showAds(action==='my-ads'?'mine':adTab);return true
 }
 const supported=['publish','edit-ad','delete-ad','confirm-delete','renew-ad','finish-ad','report-ad','show-hidden']
 if(!supported.includes(action))return false
 if(!onAdBoard()||board.status!=='ready'||board.busy||adSession!==commerce.token())return true
 const post=findLiveAd(b.dataset.id)
 const ctx={session:adSession,version:panelVersion}
 switch(action){
 case 'publish':openLiveAdEditor(null);break
 case 'edit-ad':if(post?.own)openLiveAdEditor(post);break
 case 'report-ad':openLiveReport(post);break
 case 'show-hidden':void changeLiveAd(null,'restore',ctx);break
 case 'renew-ad':case 'finish-ad':
  if(post?.own)void changeLiveAd(post,action==='renew-ad'?'renew':'finish',ctx);break
 case 'delete-ad':
  if(post?.own){
   const feedback=reactive({busy:false,error:''})
   const ErrorView={setup:()=>()=>feedback.error?h('p',{class:'form-error',role:'alert'},feedback.error):null}
   let confirmation
   const Footer={setup:()=>()=>[
    uiAction(undefined,feedback.busy?'Đang xóa…':'Xóa tin','main',{disabled:feedback.busy,onClick:()=>void changeLiveAd(post,'delete',confirmation,feedback)}),
    uiAction('return-ads','Giữ lại','light',{disabled:feedback.busy})
   ]}
   confirmation=startAdDialog('Xóa tin',[h('h3','Xóa tin “'+post.title+'”?'),h('p','Tin sẽ được gỡ khỏi bảng tin ngay sau khi xác nhận.'),h(ErrorView)],h(Footer))
  }break
 }
 return true
}
if(classifieds){
 window.setInterval(()=>void refreshAds(),10000)
 window.addEventListener('focus',()=>void refreshAds())
 window.addEventListener('online',()=>void refreshAds())
 document.addEventListener('visibilitychange',()=>void refreshAds())
 window.addEventListener(liveSessionEvent,adSessionChanged)
 window.addEventListener('storage',adSessionChanged)
}

function showStores(){
 if(live)return go('partners')
 panel('Gian hàng liên kết',[
  h(PartnersPage,{closed:closedStore,basket:basket()}),
  scenario==='closed'?uiAction('reset-case','Mở lại gian hàng mẫu','light'):null,
 ],[uiAction('browse','Xem sản phẩm')],'menu',false,false,{layer:'stores'})
}
// Every example has its own temporary basket, independent of saved selections.
let demonstration=null,priceAccepted=false
const examples=[
 ['catalog','Đang tải và lỗi danh mục','Thử tải lại khi kết nối gián đoạn.'],
 ['image','Không tải được ảnh','Giữ tên, giá và nút đặt món.'],
 ['out','Hết dung tích và thiếu món trong combo','DOP Classic 330 ml hết hàng. Chọn dung tích khác hoặc sửa giỏ.'],
 ['short','Tồn kho giảm','Giỏ có 3 lon, cửa hàng chỉ còn 2.'],
 ['price','Giá thay đổi','Duyệt lại giá trước khi tiếp tục.'],
 ['expired','Mã giảm giá hết hạn','Thử mã DOP10, sau đó chọn mã thay thế.'],
 ['closed','Gian hàng tạm đóng','Đơn nhiều nơi có món của Tiệm Bánh Bơ.'],
 ['fail-order','Gửi đơn thất bại','Xác nhận đơn để thử gửi lại với thông tin đã điền.'],
 ['unknown','Chưa rõ kết quả gửi đơn','Kiểm tra trạng thái trước khi thử lại.'],
 ['ad-error','Lỗi lưu tin rao','Điền tin và thử lưu lần nữa.']
]

function casesPanel(){
 panel('Thử các tình huống',stack([
  h('p',{class:'help'},'Giỏ, tin và đơn trong phần này dùng dữ liệu riêng. Thoát thử để quay lại dữ liệu của bạn.'),
  h('div',examples.map(([key,label,text])=>h('button',{type:'button',class:'merchant','data-act':'run-case','data-case':key},
   [h('span',{class:'line-text'},[h('b',label),h('small',text)]),uiLine()]))),
 ]),demonstration?uiAction('exit-case','Thoát thử'):null,'info')
}
function startExample(kind){
 if(!examples.some(v=>v[0]===kind))return
 if(!demonstration){
  demonstration={original:{...state},drafts:cartDrafts,prices:[catalog[8].price,catalog[8].originalPrice]}
 }
 closeDrawer()
 $('.case-exit')?.remove()
 document.body.insertAdjacentHTML('beforeend','<button class="case-exit" data-act="exit-case">'+svg('close')+'Thoát thử</button>')
 chooseExample(kind)
}
function restorePrices(){
 const [price,original]=demonstration.prices
 Object.assign(catalog[8],{price,originalPrice:original})
 for(const c of combos)c.originalPrice=c.parts.reduce((sum,i)=>sum+catalog[i].price,0)
}
function chooseExample(kind){
 const currentDraft=$('#checkout',drawer)
 if(currentDraft)delete currentDraft.dataset.owner
 scenario=kind;priceAccepted=false;priceNotice=undoAddition=deletedLine=null;stockNotice=checkoutNotice=''
 cartDrafts=new Map()
 restorePrices()
 Object.assign(state,{favorites:[],recent:[],updates:[],places:[],personal:{},otherGroups:[],group:null,inGroup:false,posts:[],hiddenAds:[],orders:[],ordered:{},voucher:''})
 if(kind==='price'){catalog[8].price=12000;restoreComboPrices()}
 if(kind==='out')state.personal={'combo-2':1,3:1}
 if(kind==='short')state.personal={8:3}
 if(kind==='price')state.personal={8:2,3:1}
 if(kind==='expired')state.personal={8:12}
 if(kind==='closed')state.personal={6:1,3:1,8:1}
 if(['fail-order','unknown'].includes(kind)){
  state.personal={8:1,3:1}
  cartDrafts.set('personal',{name:'Mai',office:'Lễ tân, tầng 5'})
 }
 updateCart()
 if(kind==='catalog')return catalogLoading(true)
 if(kind==='image')return go('detail',8,'initial')
 if(kind==='ad-error')return newAd()
 if(kind==='fail-order'||kind==='unknown')return checkout()
 cart()
}
function restoreComboPrices(){
 for(const c of combos)c.originalPrice=c.parts.reduce((sum,i)=>sum+catalog[i].price,0)
}
function exitExample(){
 if(!demonstration)return
 clearDraft()
 clearTimeout(loadingTimer)
 closeDrawer()
 restorePrices()
 Object.assign(state,demonstration.original)
 cartDrafts=demonstration.drafts;demonstration=null;scenario=''
 priceNotice=deletedLine=undoAddition=searchReturn=null
 stockNotice=checkoutNotice=''
 $('.case-exit')?.remove()
 try{writeStorefrontHistory({},'','#trang-chu')}catch{}
 go('home',0,'initial').then(()=>notify('Đã về giỏ và dữ liệu của bạn'))
}
const closedStore=id=>scenario==='closed'&&id===2
const expiredCode=v=>scenario==='expired'&&v.code==='DOP10'
const skuLimit=sku=>closedStore(catalog[sku].shop)||scenario==='out'&&sku===8?0:scenario==='short'&&sku===8?2:Infinity
function used(sku){
 return selectedLines().reduce((count,[id,n])=>count+(getSku(id).includes(sku)?n:0),0)
}
function stockProblem(id,addCount=0){
 if(itemFor(id).sourceId)return liveStockProblem(id,selectedLines(),addCount)
 if(!['closed','out','short'].includes(scenario))return ''
 for(const sku of getSku(id)){
  const p=catalog[sku],limit=skuLimit(sku)
  if(!Number.isFinite(limit))continue
  if(closedStore(p.shop))return stores[p.shop].name+' tạm đóng cửa.'
  if(!limit)return `${p.name} ${p.amount} đã hết hàng.`
  if(used(sku)+addCount>limit)return `${p.name} ${p.amount} chỉ còn ${limit} phần, tính cả món trong combo.`
 }
 return ''
}
function cartIssues(){
 const blocked=[]
 for(const [id] of selectedLines()){
  const reason=stockProblem(id)
  if(reason&&!blocked.includes(reason))blocked.push(reason)
 }
 if(scenario==='price'&&!priceAccepted&&used(8)>0)blocked.push('DOP Classic 330 ml đổi từ 10.000đ lên 12.000đ. Tổng đã cập nhật theo giá mới.')
 return blocked
}

function stockWarning(){
 const problems=cartIssues()
 if(!problems.length&&!stockNotice)return null
 const note=stockNotice
 stockNotice=''
 return h('div',{class:'message attention',role:'alert'},[problems.join(' ')||note,
  problems.length?(scenario==='price'?uiAction('accept-price','Đồng ý giá mới','light'):
   isLocked()?uiAction('group','Mở quản lý nhóm','light'):
   catalogState==='demo'?uiAction('fix-items',scenario==='short'?'Giảm còn 2 phần':'Bỏ món không còn bán','light'):null):null,
 ])
}
function explainStock(id,msg){
 panel('Kiểm tra sản phẩm',stack([h('h3',titleOf(id)),h('p',msg),
  itemFor(id).parts?h('p','Combo chỉ bán khi có đủ thành phần.'):null,
 ]),[uiAction('cart','Xem giỏ'),uiAction('browse','Chọn món khác','light')])
}
// Check embedded photographic assets once, and allow retry after decoding failure.
const mediaState=new Map()
function hasImageError(screen){
 if(!window.Image?.prototype.decode)return false
 let failed=false
 for(const pack of $$('.feature .pack',screen)){
  const id=pack.className
  if(!mediaState.has(id)){
   const value=getComputedStyle(pack).backgroundImage
   const match=/^url\(["']?([^"')]+)["']?\)$/.exec(value)
   if(!match)continue
   const probe=new Image()
   mediaState.set(id,probe)
   probe.src=match[1]
   probe.decode().then(()=>{if(mediaState.get(id)===probe)mediaState.set(id,true)},()=>{
    if(mediaState.get(id)!==probe)return
    mediaState.set(id,false)
    syncProducts()
   })
  }
  if(mediaState.get(id)===false)failed=true
 }
 return failed
}
function syncProducts(){
 const panel=$('#stage .screen:last-child')
 if(!panel)return
 const product=route.view==='combo'||route.view==='detail'
 if(product){
  const id=currentId(),issue=stockProblem(id,1),isImage=(scenario==='image'&&Number(id)===8)||hasImageError(panel)
  const button=$('.purchase-btn',panel),presentation=$('.feature',panel)
  if(button){
   const stop=!!issue||isLocked()||groupPaused.value
   button.disabled=stop
   const status=groupPaused.value?'Chưa thể thêm vào nhóm':isLocked()?'Giỏ nhóm đã khóa':issue?(issue.includes('tạm đóng')?'Gian hàng tạm đóng':issue.includes('chỉ còn')?'Đã đạt giới hạn':'Tạm hết hàng'):''
   const label=$('.purchase-cta-label',button),stateLabel=$('.purchase-state-label',button)
   if(label&&stateLabel){label.hidden=stop;stateLabel.hidden=!stop;stateLabel.textContent=status}
   else button.textContent=status||'Thêm '+cartWord()
   $('.stock-label',panel)?.remove()
   if(issue)button.insertAdjacentHTML('beforebegin',`<span class="stock-label" role="status">${html(issue)}</span>`)
  }
  if(presentation){
   presentation.classList.toggle('no-picture',isImage)
   $('.picture-error',panel)?.remove()
   if(isImage)presentation.insertAdjacentHTML('afterend',`<div class="picture-error" role="status">${svg('gallery')}<span>Chưa tải được ảnh</span>${btn('retry-picture','Tải lại ảnh','light')}</div>`)
  }
 }
 syncProductRows($$('.shop-card',panel))
 syncSearchResults()
}
function syncSearchResults(){
 syncProductRows($$('#results .row',drawer))
}
function syncProductRows(rows){
 if(!rows.length)return
 const locked=isLocked()
 for(const el of rows){
  const link=$('.shop-card-link,.search-item',el)
  if(!link)continue
  const id=link.dataset.id,msg=stockProblem(id,1)
  const price=$('.price-line .shop-price',el)
  if(price&&msg&&!price.dataset.original){price.dataset.original=price.innerHTML;price.textContent=msg.includes('tạm đóng')?'Tạm đóng':'Hết suất'}
  else if(price&&!msg&&price.dataset.original){price.innerHTML=price.dataset.original;delete price.dataset.original}
  el.classList.toggle('not-available',!!msg)
  for(const button of $$('[data-act=quick-add],[data-act=card-add]',el)){
   const disabled=Boolean(msg)||locked
   const title=msg||(locked?'Giỏ đã khóa':button.getAttribute('aria-label'))
   if(button.disabled!==disabled)button.disabled=disabled
   if(button.title!==title)button.title=title
  }
 }
}
let loadingTimer
function catalogLoading(fail){
 panel('Sản phẩm',h(LoadingState,{title:'Đang tải sản phẩm…'}))
 clearTimeout(loadingTimer)
 loadingTimer=setTimeout(()=>{
  if(!drawerOpen||!$('.spin',drawer)||scenario!=='catalog')return
  if(fail)panel('Sản phẩm',emptyState('bag','Chưa tải được danh mục','Kiểm tra kết nối rồi thử lại.'),uiAction('reload-catalog','Thử lại'))
  else{scenario='';go('shelf')}
 },700)
}
function caseAction(action,b){
 switch(action){
 case 'cases':casesPanel();break
 case 'run-case':startExample(b.dataset.case);break
 case 'exit-case':exitExample();break
 case 'reset-case':scenario='';showStores();break
 case 'retry-picture':if(scenario==='image')scenario='';mediaState.clear();syncProducts();break
 case 'reload-catalog':catalogLoading(false);break
 case 'accept-price':priceAccepted=true;cart();break
 case 'fix-items':{
  if(isLocked())break
  const remaining=new Map()
  for(const {items} of members())for(const [id,n] of Object.entries(items)){
   const parts=getSku(id)
   const allowed=Math.min(n,...parts.map(k=>remaining.get(k)??skuLimit(k)))
   if(allowed>0)items[id]=allowed
   else delete items[id]
   parts.forEach(k=>remaining.set(k,(remaining.get(k)??skuLimit(k))-allowed))
  }
  save();cart();break
 }
 default:return false
 }
 return true
}


// The companion page uses two live copies, each isolated from local data.
async function openSample(kind){
 if(location.hash&&location.hash!=='#trang-chu')return openHash(true)
 if(isContentView(kind))return go(kind,0,'initial')
 if(kind==='combos')return go('shop',4,'initial')
 if(kind==='team-combo')return go('combo','combo-4','initial')
 if(kind==='shelf')return go('shelf',0,'initial')
 if(kind==='size')return go('detail',8,'initial',0,2)
 if(kind==='crystal')return go('detail',14,'initial')
 if(kind==='diet')return go('detail',11,'initial')
 if(kind==='bundle')return go('combo','combo-7','initial')
 await go('home',0,'initial')
 if(kind==='new')return activeTour.preview()
 if(kind==='cases')return casesPanel()
 if(kind==='ads'){
  state.posts=[{id:makeId(),created:Date.now(),until:Date.now()+7*day,title:'Tặng sách về thiết kế',body:'Mình đã đọc xong hai cuốn. Bạn nào cần có thể ghé lấy vào giờ nghỉ trưa.',type:'Tặng đồ',contact:'Linh · Tầng 4'}]
  return showAds('mine')
 }
 if(kind==='store')return searchPanel(2)
 if(kind==='stores')return showStores()
 if(kind==='board')return showAds()
 if(kind==='promo')return go('shop',2,'initial')
 if(kind==='group'||kind==='split'||kind==='queue'){
  state.group={id:makeId(),name:'Giờ nghỉ tầng 5',active:1,members:[{name:'An',items:{8:1,7:1}},{name:'Bảo',items:{4:1}}],voucher:'DOP10'}
  state.inGroup=true;updateCart()
  if(kind==='queue'){
   Object.assign(state.group,{deadline:Date.now()+3600000,until:Date.now()+86400000,queue:[{name:'Linh',who:makeId(),revision:Date.now(),items:{13:1,6:1}}]})
   return showGroup()
  }
  if(kind==='group')return showGroup()
  return cart()
 }
 if(kind==='checkout'||kind==='receipt'||kind==='discount'){
  state.personal={2:2,3:1,8:3};state.voucher='DOP10';updateCart()
  if(kind==='discount'){
   cart();changeLine($('#drawer [data-id="2"][data-diff="-1"]'));return
  }
  cartDrafts.set('personal',{name:'Linh',office:'Quầy lễ tân, tầng 5',note:'Giao lúc nghỉ trưa'})
  checkout()
  if(kind==='receipt'){reviewPayment();submitOrder()}
  return
 }
 if(examples.some(ex=>ex[0]===kind))startExample(kind)
}




function createGroup(data){
 if(state.group)state.otherGroups.unshift(state.group)
 state.group={id:makeId(),locked:false,name:data.name,active:0,members:[{name:data.member,items:{}}],voucher:''}
 activateProject(0)
 $('#live').textContent='Đã tạo nhóm '+data.name
}
function changeMember(name,index,adding){
 const g=state.group
 if(!g||g.guest||g.locked)return
 if(adding){
  g.members.push({name,items:{}})
  g.active=index
  const entry=$('#teammate')
  if(entry)entry.value=''
 }else{
  const member=g.members[index]
  if(!member)return
  member.name=name
  closeDrawer()
 }
 state.inGroup=true
 save()
 const person=$('.team-person[data-id="'+index+'"]')
 person?.focus({preventScroll:true})
 person?.scrollIntoView({block:'nearest'})
 $('#live').textContent=(adding?'Đã thêm ':'Đã đổi tên thành ')+name
}
window.addEventListener('dop-v43-notification-open',event=>{
 const target=event.detail
 if(!live||!target||submission)return
 if(target.type==='offer')void go('shop',2)
 else if(target.type==='ads')showAds('all','',target.focus??null)
 else if(target.type==='group')void native.openGroup(target.code)
 else if(target.type==='order')void native.orders(target.id)
 else if(target.type==='seller')void native.account('seller',target.id)
 else if(target.type==='wallet')void native.account('wallet',target.focus)
 else if(target.type==='prepaid')void native.prepaid({focus:target.focus})
})
window.addEventListener('popstate',handlePanelHistory)
function handlePanelHistory(){
 if(submission){history.forward();return}
 if(deferSellerHistory(handlePanelHistory))return
 if(!groupCheckoutHost.hidden){clearGroupCheckoutPage();native.invalidate()}
 if(layers.pop({close:()=>closeDrawer(true),cart,checkout,payment:reviewPayment,account:()=>openHash(),prepaid:()=>openHash(),rebuy:()=>openHash(),orders:()=>live?openHash():orders(),ads:()=>showAds('all','',classifiedDestination('/'+location.hash.slice(1))),stores:showStores,
  vouchers:()=>{layers.detach();openHash()},groupHome:()=>{layers.detach();openHash()},groupHistory:()=>{layers.detach();openHash()},
  order:()=>live?native.orders(location.hash.split('/')[1]):orderPage(state.orders.find(o=>location.hash==='#don-hang/'+o.id)),dialog:()=>live&&location.hash.startsWith('#tham-gia/')?openHash():layers.close()}))return
 if(!returnEntry&&searchReturn&&['detail','combo'].includes(route.view)&&!/^#(mon-|combo-)/.test(location.hash))returnEntry=searchReturn&&{origin:searchReturn,search:searchReturn,scroll:searchReturn.scroll}
 openHash()
}
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||document.querySelector('.v43-inbox[open],.v43-inbox[data-open=true]')||!groupCheckoutHost.hidden||drawerOpen||e.ctrlKey||e.altKey||e.metaKey||!(e.target instanceof Element))return
 if(playing){stopReel();if(e.key==='Escape')return}
 if(e.key==='Escape'&&route.view==='group'&&creatingProject&&state.group){showGroup();return}
 if(e.key==='Escape')route.view==='detail'||route.view==='combo'?backFromDetail():go('home')
 if(e.defaultPrevented||e.target.closest('input,textarea,select,[contenteditable]'))return
 if(activeTour&&(viewport.classList.contains('tour-pinned')||e.target.closest('.home-collections'))){
  if(!e.target.matches('input,[role=tab]')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault()
   activeTour.stepBy(e.key==='ArrowLeft'?-1:1)
  }
  return
 }
 if(route.view==='shop'||route.view==='group'||isContentView(route.view))return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  if(e.target.closest('.shop-filters,.sizes'))return
  e.preventDefault()
  step(e.key==='ArrowLeft'?-1:1)
 }
})
// Outside the catalog, preserve the original stage gesture, with the same
// cancellation hygiene. Catalog contacts are exclusively owned by mountShelf.
stage.addEventListener('touchstart',e=>{
 dragStart=route.view==='shelf'||e.touches.length!==1||e.target.closest('.home-collections,.shelf-grid')?null:e.touches[0]
},{passive:true})
stage.addEventListener('touchend',e=>{
 const start=dragStart
 dragStart=null
 if(!start||route.view==='shelf'||drawerOpen||!groupCheckoutHost.hidden||e.touches.length)return
 const t=Array.from(e.changedTouches).find(t=>t.identifier===start.identifier)
 if(!t)return
 const dx=t.clientX-start.clientX,dy=t.clientY-start.clientY
 if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.6){
  if(playing)stopReel()
  step(dx<0?1:-1)
 }
},{passive:true})
stage.addEventListener('touchcancel',()=>dragStart=null)
function shelfInputAllowed(screen){
 return route.view==='shelf'&&screen===stage.lastElementChild&&screen?.classList.contains('shelf')&&
  !screen.inert&&!viewport.hidden&&!drawerOpen&&!layers.closing&&groupCheckoutHost.hidden&&!playing&&!submission&&
  !viewport.classList.contains('spatial-page-busy')&&!$('.shelf-flight-return-scene',stage)&&
  !document.querySelector('.v43-inbox[open],.v43-inbox[data-open=true]')
}
function shelfStops(){
 const grid=$('#stage>.screen:last-child .shelf-grid')
 if(!grid)return [0]
 // Layout positions (offsetTop), rather than animated rectangles or the
 // currently transforming heading, keep row stops stable while cards enter.
 const rows=$$('.item',grid).filter(el=>el.offsetParent).map(el=>el.offsetTop)
 return shelfRowStops(rows,document.documentElement.scrollHeight-innerHeight)
}
function shelfCategory(direction){
 const screen=stage.lastElementChild
 if(!shelfInputAllowed(screen))return false
 const options=currentShelfOptions().filter(o=>!o.disabled)
 const at=options.findIndex(o=>o.value===route.i)
 const next=options[at+direction]
 if(at<0||!next)return false
 filterShop(next.value)
 // Only scroll the overflow strip, never the document whose position the
 // category/nav history owns. Re-query after Vue has updated the selection.
 nextTick(()=>{
  if(!shelfInputAllowed(screen)||route.i!==next.value)return
  const strip=$('.shop-filters',screen),chip=strip&&$('button[aria-pressed=true]',strip)
  if(!chip)return
  const a=strip.getBoundingClientRect(),b=chip.getBoundingClientRect()
  if(b.left<a.left)strip.scrollLeft+=b.left-a.left
  else if(b.right>a.right)strip.scrollLeft+=b.right-a.right
 })
 return true
}
const shelfWheel=createShelfWheel()
let rowTarget=null,rowTargetTime=0
function retireShelfInput(){
 shelfEvents?.resetInput()
 shelfWheel.interrupt(performance.now())
 rowTarget=null
}
function resetShelfWheel(){
 shelfWheel.reset()
 rowTarget=null
}
window.addEventListener('blur',resetShelfWheel,{passive:true})
window.addEventListener('pagehide',resetShelfWheel,{passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetShelfWheel()})
window.addEventListener('scrollend',()=>{rowTarget=null},{passive:true})
for(const event of ['pointerdown','touchstart','keydown'])
 window.addEventListener(event,()=>{rowTarget=null},{passive:true})
window.addEventListener('resize',resetShelfWheel,{passive:true})
window.addEventListener('wheel',e=>{
 const time=performance.now()
 if(!shelfInputAllowed(stage.lastElementChild)||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||
    e.target.closest?.('.shelf-links,.dialog,#drawer-host,#topbar,.app-tabbar,.group-mode-signal,.toast-wrap,.pages,.card-controls,.touch-cart,input,textarea,select,[contenteditable]')){
  shelfWheel.interrupt(time)
  rowTarget=null
  return
 }
 const mode=e.deltaMode // Read mode before deltas (browser compatibility).
 const action=shelfWheel.sample({x:e.deltaX,y:e.deltaY,mode,shift:e.shiftKey,time,height:innerHeight},!mobile.matches)
 if(action.consume&&e.cancelable)e.preventDefault()
 if(!e.cancelable||!action.consume)return
 if(action.category){
  rowTarget=null
  shelfCategory(action.category)
 }else if(action.row){
  const stops=shelfStops(),y=window.scrollY
  // Rapid discrete wheel notches can arrive before smooth scrolling ends.
  const origin=rowTarget!==null&&time-rowTargetTime<450?rowTarget:y
  const target=nextShelfRow(stops,origin,action.row)
  rowTarget=target;rowTargetTime=time
  if(Math.abs(target-y)>2)window.scrollTo({top:target,behavior:reduce.matches?'instant':'smooth'})
 }
},{passive:false})
let wheelUntil=0
window.addEventListener('wheel',e=>{
 if(shelfWheel.active(performance.now())||document.querySelector('.v43-inbox[open],.v43-inbox[data-open=true]')||!groupCheckoutHost.hidden||drawerOpen||playing||route.view==='shop'||route.view==='group'||route.view==='shelf'||mobile.matches||Math.abs(e.deltaY)<25||e.ctrlKey||document.documentElement.scrollHeight>innerHeight+2)return
 if(Date.now()<wheelUntil){wheelUntil=Date.now()+350;return}
 wheelUntil=Date.now()+950
 if(route.view==='detail'||route.view==='combo')step(e.deltaY>0?1:-1)
 else if((route.i===0&&e.deltaY>0)||(route.i===1&&e.deltaY<0))step(1)
 else if(route.view==='home'&&route.i===1&&e.deltaY>0)go('shelf')
},{passive:true})
document.addEventListener('click',e=>{
 if(playing){stopReel();e.preventDefault();return}
 const target=e.target.closest('[data-act]')
 if(!target||target.disabled)return
 const action=target.dataset.act
 if(submission)return
 if(flowAction(action,target))return
 if((action==='detail'||action==='combo-detail')&&target.closest('#results')){
  if($('#query',drawer)){rememberSearch();save()}
  const results=$$('#results .search-item').filter(el=>el.dataset.act===action).map(el=>action==='detail'?Number(el.dataset.id):el.dataset.id)
  searchReturn={...route,saved:!$('#query',drawer),store:shop,cat:searchModel.category,q:searchModel.query,source:searchModel.source,results,size:serve,scroll:listPosition(),y:$('.dialog-content').scrollTop}
 }else if((action==='detail'||action==='combo-detail')&&target.closest('#drawer[data-presentation=rebuy]')){
  const rebuyOrderId=target.closest('[data-rebuy-order]')?.dataset.rebuyOrder
  if(rebuyOrderId)searchReturn={...route,rebuyOrderId,size:serve,scroll:listPosition()}
 }else if((action==='detail'||action==='combo-detail')&&target.closest('#drawer[data-page=stores]')){
  searchReturn={...route,fromStores:true,size:serve,scroll:listPosition(),y:$('.dialog-content',drawer)?.scrollTop??0}
 }
 if(action==='shop-section'||action==='info'||action==='login'||action==='register'||action==='partner-seller'||action==='partner-hub'){
  if(target.tagName==='A'&&(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey))return
  e.preventDefault()
 }
 const i=Number(target.dataset.id)
 switch(action){
  case 'home':go('home');break
  case 'menu':showMenu();break
  case 'demo':playReel();break
  case 'reload-live-catalog':location.reload();break
  case 'info':go('about');break
  case 'login':case 'register':go(action);break
  case 'account':if(live)native.account();break
  case 'account-back':if(layers.parent==='account')history.back();else if(live)native.account();break
  case 'prepaid-back':if(layers.parent==='prepaid'||layers.parent==='account')history.back();else closeDrawer();break
  case 'addresses':if(live)native.account('addresses');break
  case 'share':share();break
  case 'copy-share':copyText($('.summary-copy',drawer).value);break
  case 'open-demo':if(['rao-vat','gian-hang','tinh-huong'].includes(target.dataset.demo))location.assign('/?demo=1#'+target.dataset.demo);break
 case 'updates':if(live)native.orders();else activity();break
  case 'open-update':if(target.dataset.target==='group')showGroup();else orderPage(state.orders.find(o=>o.id===target.dataset.target));break
  case 'favorites':favorites();break
  case 'favorite':{
   if(commerce){
    if(!liveBusy){
     liveBusy=true
     const owner=commerce.token(),version=revision
     const current=()=>commerce.token()===owner&&version===revision&&target.isConnected
     void commerce.favorite(itemFor(route.view==='detail'?currentId():route.i)).then(result=>{
      if(!current())return
      if(result===null)native.account('wishlist')
      else{closeDrawer();notify(result?'Đã lưu yêu thích':'Đã bỏ khỏi yêu thích')}
     }).catch(e=>{if(current())notify(e.message)}).finally(()=>{liveBusy=false})
    }
    break
   }
   const k=String(route.i),at=state.favorites.indexOf(k)
   if(at<0)state.favorites.unshift(k);else state.favorites.splice(at,1)
   save();closeDrawer();notify(at<0?'Đã lưu yêu thích':'Đã bỏ khỏi yêu thích');break
  }
  case 'find':searchPanel();break
  case 'catalog-list-filters':showCatalogListFilters();break
  case 'catalog-list-reset':if(route.filters)go('shelf',0,'push',0,1,1,{...DEFAULT_FILTERS});break
  case 'next':step(1);break
  case 'prev':step(-1);break
  case 'slide':go('home',i);break
  case 'close':closeDrawer();break
  case 'browse':
   if(route.view==='detail'&&shopOrigin?.view==='shelf'&&!searchReturn)backFromDetail()
   else go('shelf',0)
   break
  case 'more':if(route.view==='shelf')closeDrawer();else go('shop',route.view==='shop'&&route.i!==5?route.i:0);break
  case 'back':backFromDetail();break
  case 'shop-section':go('shop',i);break
  case 'combo-detail':go('combo',target.dataset.id);break
  case 'combo-info':showComboInfo();break
  case 'use-voucher':setVoucher(target.dataset.code,!!target.closest('#drawer'));break
  case 'remove-voucher':priceNotice=null;saveVoucher('');if(drawerOpen)cart();else notify('Đã gỡ mã giảm giá');break
  case 'shelf':go('shelf',i);break
  case 'clear':Object.assign(searchModel,{category:0,query:'',source:'all'});searchPanel(shop,true);break
  case 'detail':go('detail',i,'push',0,Number(target.dataset.unit)||1);break
  case 'product-info':showInfoProduct();break
  case 'product-nutrition':{
   const p=catalog[currentId()]
   if(p?.facts?.length)panel(p.name,facts(p))
   break
  }
  case 'buy':add(currentId(),Number(target.dataset.count)||1,target);mountDetail(stage.lastElementChild);syncProducts();break
  case 'buy-now':{
   if(!live||liveBusy||route.view!=='detail')break
   const id=currentId(),page=stage.lastElementChild,origin=panelVersion
   liveBusy=true;target.disabled=true;target.setAttribute('aria-busy','true')
   void Promise.resolve(native.buyNow(itemFor(id),Number(target.dataset.count)||1,()=>route.view==='detail'&&currentId()===id&&stage.lastElementChild===page&&panelVersion===origin)).finally(()=>{
    liveBusy=false
    if(target.isConnected){target.disabled=itemFor(id).available===0;target.removeAttribute('aria-busy')}
   })
   break
  }
  case 'detail-pair':if(live&&!liveBusy&&route.view==='detail')void native.addPair(itemFor(route.i));break
  case 'quick-add':add(target.dataset.id,1,target);break
  case 'undo-add':{
   if(!undoAddition||isLocked())break
   const {items,i,before}=undoAddition
   if(items!==basket())break
   if(before)items[i]=before
   else delete items[i]
   undoAddition=null
   save()
   if($('#query',drawer)){quick.message='Đã hoàn tác';quick.undo=false;syncSearchResults()}else notify('Đã hoàn tác')
   break
  }
  case 'undo-delete':{
   if(!deletedLine||isLocked())break
   const {items,i,n}=deletedLine
   items[i]=n
   const code=deletedLine.code
   deletedLine=null
   if(code&&!voucherCode())saveVoucher(code)
   else save()
   cart();break
  }
  case 'cart':if(layers.current==='checkout'&&layers.parent==='cart')history.back();else cart();break
  case 'quantity':case 'remove':changeLine(target);break
  case 'checkout':checkout();break
  case 'copy-cart':copyText(receipt().text);break

  case 'browse-group':{const room=chrome.groupShortcut??chrome.groupMode;if(live&&room)native.openGroup(room.code);break}
  case 'group-start':if(live)native.beginGroup();else showGroup();break
  // Storefront parity: "Đặt nhóm" opens the cart at the group entry (create, join, my groups).
  case 'group':if(live){if(target.closest('#drawer'))native.groupBack();else if(target.closest('#nav,.app-tabbar'))void native.beginGroup();else void native.groupEntry()}else showGroup();break
  case 'group-mode-personal':if(live)native.setShoppingMode('personal');break
  case 'teams':projectList();break
  case 'create-team':
   closeDrawer();creatingProject=true;redrawGroup()
   window.scrollTo(0,0)
   startGroup(stage.lastElementChild)
   $('#new-group input').focus({preventScroll:true})
   break
  case 'change-team':activateProject(i);break
  case 'team-options':projectSettings();break
  case 'edit-member':editPerson(i);break
  case 'individual':
   if(route.view==='group'){
    state.inGroup=false;save()
    go('shelf').then(()=>{if(route.view==='shelf'&&!state.inGroup)switchCart(false)})
   }else switchCart(false)
   break
  case 'group-cart':switchCart(true);break
  case 'ads':showAds();break

  case 'partner-seller':if(live&&validSellerId(target.dataset.seller))void go('partners',target.dataset.seller);break
  case 'partner-hub':if(live)void go('partners');break
  case 'stores':if(layers.parent==='stores')history.back();else showStores();break
  case 'open-store':if(!closedStore(i))searchPanel(i);break
 }
})
function enforceDeadline(){
 const g=state.group
 if(!g||g.guest||!g.deadline||g.locked||g.deadline>Date.now()||g.queue?.length)return
 g.locked=true
 updateLog(g.name+' · Đã tới giờ chốt','group');save()
 if(drawerOpen&&layers.current==='cart')cart()
}
window.setInterval(enforceDeadline,3000)
window.addEventListener('focus',enforceDeadline)
enforceDeadline()
if(commerce)window.addEventListener('storage',event=>{
 if((event.key===null||event.key===CUSTOMER_ACCESS_TOKEN_KEY)&&location.hash==='#yeu-thich')closeDrawer()
})
const native=commerce?createNativeCommerce({api:commerce,panel,go,registerSellerLeave,deferSellerExit,notify,addedToCart,close:closeDrawer,copy:copyText,
 refreshCount:refreshLiveCount,isOpen:()=>drawerOpen||!groupCheckoutHost.hidden,drawer,makeId,
 showGroupRoomPage,showGroupCheckoutPage,leaveGroupCheckoutPage,isGroupReviewEntry,groupCheckoutHost,onGroupShortcut:entry=>{chrome.groupShortcut=entry},onGroupMode:mode=>{chrome.groupMode=mode;addsToGroup.value=!!mode;groupPaused.value=!!mode?.blocked}}):null
if(live){
 watch(liveStockRevision,()=>{
  if(route.view!=='detail'||!itemFor(currentId()).partnerStore)return
  const screen=stage.lastElementChild
  if(!screen?.querySelector('.detail-outlet'))return
  // Update the mounted detail rather than replaying the shelf transition.
  mountDetail(screen)
  syncProducts()
 })
 void native.restoreShopping().then(refreshLiveCount)
 window.addEventListener('pageshow',()=>void native.restoreShopping().then(refreshLiveCount))
 window.addEventListener('online',native.keepGroupCurrent)
 document.addEventListener('visibilitychange',native.keepGroupCurrent)
 window.setInterval(native.keepGroupCurrent,5000)
}
if(frameSample)openSample(frameSample)
else {
 if(live)layers.restoreTask()
 const savedPurchase=live?null:layers.restorePurchase()
 if(!savedPurchase)openHash(true)
 else openHash(true,savedPurchase.base).then(()=>{
  if(layers.current!==savedPurchase.layer||drawerOpen)return
  if(savedPurchase.layer==='cart')return cart()
  const canCheckout=Boolean(sum()&&!cartIssues().length&&!isGuest()&&!(groupMode()&&state.group.queue?.length))
  if(!canCheckout){
   history.go(savedPurchase.layer==='payment'?-2:-1)
   return
  }
  if(savedPurchase.layer==='payment'){
   checkoutNotice='Kiểm tra lại thông tin nhận hàng trước khi thanh toán.'
   history.back()
  }else checkout()
 })
}
}
