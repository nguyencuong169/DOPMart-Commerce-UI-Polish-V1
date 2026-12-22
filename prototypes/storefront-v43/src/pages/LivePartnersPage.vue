<script setup lang="ts">
import { cardSellerLabel } from '../../../../apps/commerce-seller-label'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import { catalog, liveIds, plain, registerLivePartnerProduct } from '../domain/catalog'
import { money } from '../domain/format'
import { cartWord, groupPaused } from '../domain/addTarget'
import { registerLiveDetailRoute } from '../storefront/router'
import { liveApiBase } from '../services/liveCommerce'
import { fetchPartnerMenu, fetchPartnerProduct, fetchPartnerStore, fetchPartnerStores, samePartnerOffer, type PartnerDish, type PartnerStore } from '../services/partnerStores'

const props = defineProps<{
 storeId?: string
 addDish: (dish: PartnerDish, target: HTMLElement | null) => Promise<boolean>
 openDish: (id: number) => void
 captureDestination: () => () => boolean
}>()
const base = liveApiBase(import.meta.env.VITE_V43_API_BASE_URL)
const stores = ref<PartnerStore[]>([])
const menus = ref<Record<string, PartnerStore>>({})
const expanded = ref<Record<string, boolean>>({})
const menuErrors = ref<Record<string, string>>({})
const menuBusy = ref<Record<string, boolean>>({})
const brokenImages = ref<Record<string, boolean>>({})
const initialized = ref(false)
const loading = ref(false)
const error = ref('')
const feedback = ref('')
const writing = ref('')
const opening = ref('')
const filter = ref<'all'|'open'|'closed'>('all')
const query = ref('')
let alive = true
let lastFetch = 0
const statusText = (s: PartnerStore) => s.isOpenNow ? 'Đang nhận đơn' : s.availability === 'outside_hours' ? 'Ngoài giờ mở bán' : 'Đang tạm nghỉ'
const liveProductId = (productId: string) => liveIds.find(id => catalog[id]?.sourceId === productId)
const openCount = computed(() => stores.value.filter(s => s.isOpenNow).length)
const filters = computed(() => ([
 { value: 'all', title: 'Tất cả', count: stores.value.length },
 { value: 'open', title: 'Đang nhận đơn', count: openCount.value },
 { value: 'closed', title: 'Chưa nhận đơn', count: stores.value.length - openCount.value },
] as const))
const visible = computed(() => {
 const terms = plain(query.value).trim().split(/\s+/).filter(Boolean)
 return stores.value.map(s => menus.value[s.id] ?? s).filter(s =>
  (filter.value === 'all' || (filter.value === 'open') === s.isOpenNow) &&
  terms.every(term => plain(s.name + ' ' + s.tagline).includes(term))
 )
})
const featured = (s: PartnerStore) => props.storeId || expanded.value[s.id] ? s.menu : s.menu.slice(0, 4)
async function refresh() {
 if (loading.value) return
 lastFetch = Date.now()
 loading.value = true
 error.value = ''
 try {
  const items = props.storeId ? [await fetchPartnerMenu(base, props.storeId)] : await fetchPartnerStores(base)
  if (!alive) return
  // Only keep a menu if it still belongs to this exact list state. Refresh open menus in the background.
  menus.value = {}
  stores.value = items
  initialized.value = true
  await Promise.all(items.filter(s => expanded.value[s.id]).map(s => loadMenu(s.id)))
 } catch (e) {
  if (alive) error.value = e instanceof Error ? e.message : 'Chưa tải được gian hàng.'
 } finally {
  if (alive) loading.value = false
 }
}
async function loadMenu(id: string) {
 if (menuBusy.value[id]) return
 menuBusy.value[id] = true
 menuErrors.value[id] = ''
 try {
  const found = await fetchPartnerMenu(base, id)
  if (alive) {
   menus.value[id] = found
   stores.value = stores.value.map(s => s.id === id ? { ...s, ...found, menu: found.menu.slice(0, 4) } : s)
  }
 } catch(e) {
  if (alive) menuErrors.value[id] = e instanceof Error ? e.message : 'Chưa tải được thực đơn.'
 } finally {
  if (alive) menuBusy.value[id] = false
 }
}
function toggleMenu(store: PartnerStore) {
 expanded.value[store.id] = !expanded.value[store.id]
 if (expanded.value[store.id]) void loadMenu(store.id)
}
function availability(store: PartnerStore, dish: PartnerDish) {
 if (error.value) return 'Chưa xác nhận trạng thái'
 if (!store.isOpenNow) return statusText(store)
 if (!dish.available) return 'Hết hàng'
 if (!dish.unitId || dish.unitId.startsWith('legacy-')) return 'Chưa rõ quy cách'
 if (groupPaused.value) return 'Giỏ nhóm đã chốt'
 return ''
}
async function openProduct(store: PartnerStore, dish: PartnerDish) {
 if (!store.isOpenNow || opening.value) return
 const current = liveProductId(dish.id)
 if (current !== undefined) { props.openDish(current); return }
 opening.value = dish.id
 feedback.value = ''
 try {
  const product = await fetchPartnerProduct(base, store.id, dish.id)
  if (!alive) return
  const id = registerLivePartnerProduct(product, store.id)
  if (id === null) { feedback.value = 'Chưa mở được chi tiết món. Hãy thử lại.'; return }
  registerLiveDetailRoute(id)
  props.openDish(id)
 } catch (e) {
  if (alive) feedback.value = e instanceof Error ? e.message : 'Chưa mở được chi tiết món.'
 } finally {
  if (alive) opening.value = ''
 }
}
async function add(store: PartnerStore, dish: PartnerDish, event: MouseEvent) {
 if (writing.value || availability(store,dish)) return
 const stillCurrent = props.captureDestination()
 const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
 writing.value = dish.id
 feedback.value = ''
 try {
  // Revalidate the offer before touching either basket; the order API enforces it again.
  const fullMenu = !!props.storeId || !!expanded.value[store.id]
  const fresh = await (fullMenu ? fetchPartnerMenu : fetchPartnerStore)(base, store.id)
  if (!alive) return
  if (fullMenu) menus.value[store.id] = fresh
  stores.value = stores.value.map(s => s.id === store.id ? { ...s, ...fresh, menu: props.storeId ? fresh.menu : fresh.menu.slice(0, 4) } : s)
  if (!stillCurrent()) { feedback.value = 'Giỏ đang chọn đã thay đổi. Hãy thử lại.'; return }
  const current = fresh.menu.find(item => item.id === dish.id)
  if (!fresh.isOpenNow) { feedback.value = statusText(fresh) + '. Chưa thêm món.'; return }
  if (!current || !current.available) { feedback.value = 'Món không còn đủ hàng.'; return }
  if (!samePartnerOffer(current,dish)) { feedback.value = 'Giá hoặc quy cách vừa đổi. Vui lòng kiểm tra trước khi thêm.'; return }
  const ok = await props.addDish(current,target)
  if (alive && ok) feedback.value = 'Đã thêm ' + current.name + ' ' + cartWord() + '.'
 } catch(e) {
  if (alive) feedback.value = e instanceof Error ? e.message : 'Chưa thêm được món.'
 } finally {
  if (alive) writing.value = ''
 }
}
function refreshVisible() {
 if (!document.hidden && Date.now() - lastFetch >= 20000) void refresh()
}
let timer: number
onMounted(() => {
 void refresh()
 timer = window.setInterval(refreshVisible, 30000)
 document.addEventListener('visibilitychange', refreshVisible)
 window.addEventListener('focus', refreshVisible)
})
onUnmounted(() => {
 alive = false
 window.clearInterval(timer)
 document.removeEventListener('visibilitychange', refreshVisible)
 window.removeEventListener('focus', refreshVisible)
})
</script>

<template>
 <ContentPageTemplate :title="storeId ? 'Mua tại gian hàng' : 'Gian hàng liên kết'" description="Chọn món theo quầy, xem bên giao và giờ nhận đơn.">
   <template v-if="storeId" #heading-actions><a href="#gian-hang" data-act="partner-hub" class="v43-market-back">← Tất cả gian hàng</a></template>
   <section class="v43-market" aria-label="Các gian hàng liên kết">
    <div v-if="!storeId" class="v43-market-tools">
     <div class="v43-market-filters" role="group" aria-label="Lọc trạng thái gian hàng">
      <button v-for="choice in filters" :key="choice.value" type="button" :aria-pressed="filter===choice.value" @click="filter=choice.value">{{ choice.title }}<span v-if="initialized"> · {{ choice.count }}</span></button>
     </div>
     <label class="v43-market-query"><AppIcon name="search"/><span class="sr">Tìm gian hàng</span><input v-model="query" type="search" maxlength="100" placeholder="Tìm gian hàng…"></label>
    </div>
    <div role="status" class="v43-market-result">
     <span v-if="loading && !initialized">Đang tải gian hàng…</span>
     <span v-else-if="feedback">{{ feedback }}</span>
     <span v-else-if="initialized && !storeId">{{ visible.length }} / {{ stores.length }} gian hàng</span>
    </div>
    <div v-if="error" class="v43-market-empty content-card"><p>{{ error }}<template v-if="initialized"> Danh sách cũ chỉ để tham khảo.</template></p><button type="button" class="btn light" @click="refresh">Thử lại</button></div>
    <div v-else-if="initialized && !visible.length" class="v43-market-empty content-card"><p>{{ stores.length ? 'Không có gian hàng phù hợp với bộ lọc.' : 'Hiện chưa có gian hàng liên kết.' }}</p><button v-if="stores.length" type="button" class="btn light" @click="query=''; filter='all'">Xóa bộ lọc</button></div>
    <article v-for="store in visible" :key="store.id" :data-store="store.id" class="v43-market-stall">
     <header class="v43-market-stall-head">
      <div class="v43-market-meta">
       <span class="v43-market-badge" :data-open="store.isOpenNow">{{ statusText(store) }}</span>
       <span v-if="store.dailyHours">{{ store.dailyHours }} (giờ Việt Nam)</span>
       <span>{{ store.activeProductCount }} món<template v-if="store.isOpenNow && store.availableProductCount < store.activeProductCount"> · {{ store.availableProductCount }} còn hàng</template></span>
      </div>
      <h2>{{ store.name }}</h2><p v-if="store.tagline">{{ store.tagline }}</p>
      <p class="v43-market-preview">{{ store.selfFulfilled ? 'Gian hàng tự giao' : 'DOP Mart giao' }}</p>
      <details v-if="store.description || store.ownerName || store.contactInfo" class="v43-market-info">
       <summary>Thông tin gian hàng</summary>
       <p v-if="store.description">{{ store.description }}</p>
       <p v-if="store.ownerName">{{ store.ownerName }}</p>
       <p v-if="store.contactInfo">{{ store.contactInfo }}</p>
      </details>
     </header>
     <p v-if="featured(store).length < store.activeProductCount" class="v43-market-preview">Hiện {{ featured(store).length }} / {{ store.activeProductCount }} món</p>
     <p v-if="!store.menu.length" class="v43-market-preview">Chưa có món được niêm yết.</p>
     <div v-else class="v43-market-dishes">
      <article v-for="dish in featured(store)" :key="dish.id" class="v43-market-dish">
       <component :is="store.isOpenNow ? 'button' : 'div'"
        class="v43-market-product" :type="store.isOpenNow ? 'button' : undefined"
        :aria-busy="opening===dish.id || undefined" @click="openProduct(store,dish)">
        <span class="v43-market-art" aria-hidden="true">
         <img v-if="dish.image && !brokenImages[dish.image]" :src="dish.image" loading="lazy" alt="" @error="brokenImages[dish.image] = true">
         <AppIcon v-else name="bag"/>
        </span>
        <span class="v43-market-seller" :title="store.name"><AppIcon name="store" /><span>{{ cardSellerLabel(store.name) }}</span></span>
        <span class="v43-market-name">{{ dish.name }}</span>
        <small class="v43-market-spec">{{ dish.unit }}</small>
       </component>
       <div class="v43-market-dish-copy">
        <p class="v43-market-price"><strong>{{ money(dish.price) }}</strong> <del v-if="dish.oldPrice">{{ money(dish.oldPrice) }}</del></p>
        <button type="button" class="v43-market-add" :disabled="!!availability(store,dish) || !!writing"
         :aria-label="writing===dish.id ? 'Đang thêm ' + dish.name : availability(store,dish) || 'Thêm ' + dish.name + ' ' + cartWord()"
         :title="availability(store,dish) || 'Thêm ' + cartWord()" :aria-busy="writing===dish.id || undefined" @click="add(store,dish,$event)">
         <span v-if="writing===dish.id" aria-hidden="true">…</span><AppIcon v-else name="cart"/>
        </button>
        <small v-if="availability(store,dish) && store.isOpenNow" class="v43-market-availability">{{ availability(store,dish) }}</small>
       </div>
      </article>
     </div>
     <p v-if="menuErrors[store.id] && expanded[store.id]" role="status" class="v43-market-preview">{{ menuErrors[store.id] }}</p>
     <button v-if="!storeId && store.activeProductCount>4" type="button" class="btn light v43-market-menu" :disabled="menuBusy[store.id]" :aria-expanded="!!expanded[store.id]" @click="toggleMenu(store)">
      {{ menuBusy[store.id] ? 'Đang tải thực đơn…' : expanded[store.id] ? 'Thu gọn thực đơn' : 'Xem thêm món' }}
     </button>
    </article>
   </section>
 </ContentPageTemplate>
</template>

<style scoped>
.v43-market-back{display:inline-flex;align-items:center;min-height:var(--hit);color:var(--on-brand);text-underline-offset:.25em}
.v43-market{display:grid;gap:var(--space-3,16px);min-width:0;overflow-wrap:anywhere}
.v43-market-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.v43-market-filters{display:flex;gap:6px;flex-wrap:wrap}
.v43-market-filters button,.v43-market-query{min-block-size:44px;border:1px solid var(--divider);border-radius:12px;background:color-mix(in srgb,currentColor 7%,transparent)}
.v43-market-filters button{padding:6px 10px;font-weight:650;text-align:start}
.v43-market-filters button[aria-pressed=true]{background:var(--on-brand);color:var(--reference-banner-ink)}
.v43-market-query{display:flex;align-items:center;gap:8px;padding:0 10px;inline-size:min(100%,295px)}
.v43-market-query :deep(.ico){inline-size:17px;block-size:17px;flex:none}
.v43-market-query input{min-width:0;min-block-size:44px;width:100%;color:inherit;background:transparent;padding:0;border:0;box-shadow:none;outline:none;appearance:none}
.v43-market-result,.v43-market-preview{min-height:1.4em;margin:0;color:var(--secondary);font-size:.86rem}
.v43-market-empty,.v43-market-stall{display:grid;gap:var(--space-3);min-inline-size:0}
.v43-market-stall{padding-block:clamp(18px,2.6vw,36px);border-block-start:1px solid var(--divider)}
.v43-market-stall-head{display:grid;gap:var(--space-1)}
.v43-market-stall-head h2,.v43-market-stall-head p,.v43-market-dish-copy p{margin:0}
.v43-market-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:.8rem;color:var(--secondary)}
.v43-market-badge{display:inline-flex;align-items:center;gap:6px;color:var(--secondary);font-weight:700}
.v43-market-badge::before{content:"";inline-size:7px;aspect-ratio:1;border:1px solid currentColor;border-radius:50%}
.v43-market-badge[data-open=true]::before{background:currentColor}
.v43-market-info summary{min-height:var(--hit);align-content:center;cursor:pointer;width:fit-content;color:var(--secondary);font-size:.875rem}
.v43-market-info p+p{margin-top:4px}
.v43-market-dishes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(12px,2vw,28px)}
.v43-market-dish{display:grid;grid-template-rows:1fr auto;min-inline-size:0}
.v43-market-product{display:grid;align-content:start;gap:var(--space-2);min-inline-size:0;padding:0;text-align:start;background:none;color:inherit;border:0;border-radius:var(--space-4)}
.v43-market-art{display:grid;place-items:center;aspect-ratio:1.24;min-inline-size:0;border-radius:var(--space-4);background:radial-gradient(ellipse,color-mix(in srgb,currentColor 15%,transparent),transparent 74%),color-mix(in srgb,currentColor 4%,transparent)}
.v43-market-art img{display:block;width:100%;height:100%;min-height:0;padding:clamp(4px,1.2vw,16px);object-fit:contain}
.v43-market-art :deep(.ico){inline-size:28px;block-size:28px;opacity:.58}
.v43-market-name{display:block;padding-inline:var(--space-1);font-weight:700;line-height:1.35}
button.v43-market-product:hover .v43-market-name{text-decoration:underline;text-underline-offset:.18em}
.v43-market-dish-copy{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--space-1) var(--space-2);padding:var(--space-1)}
.v43-market-price{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 .4em;font-variant-numeric:tabular-nums;font-size:.92rem}
.v43-market-seller{display:flex;align-items:center;gap:var(--space-1);padding-inline:var(--space-1);min-inline-size:0;color:var(--secondary);font-size:.78rem;font-weight:700;line-height:1.25}
.v43-market-seller > span{min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v43-market-seller :deep(.ico){inline-size:1.12em;block-size:1.12em;flex:none}
.v43-market-spec{padding-inline:var(--space-1);color:var(--secondary);font-size:.78rem}
.v43-market-dish-copy :is(small,del){color:var(--secondary);font-size:.78rem}
.v43-market-dish-copy del,.v43-market-price strong{white-space:nowrap}
.v43-market-availability{grid-column:1/-1}
.v43-market-add{display:grid;place-items:center;inline-size:var(--hit);block-size:var(--hit);padding:0;border-radius:50%;border:1px solid var(--divider);background:var(--control-fill);color:var(--on-brand)}
.v43-market-add :deep(.ico){inline-size:20px;block-size:20px;pointer-events:none}
.v43-market-add:not(:disabled):hover{background:var(--on-brand);color:var(--reference-banner-ink)}
.v43-market-add:disabled:not([aria-busy]){opacity:.58;cursor:not-allowed}
.v43-market-menu{justify-self:start;min-height:44px}
.v43-market-query:focus-within,.v43-market :is(button,summary):focus-visible{outline:2px solid currentColor;outline-offset:3px}
@media(max-width:740px){
 .v43-market-dishes{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:var(--space-4)}
 .v43-market-query{inline-size:100%}
 .v43-market-art{aspect-ratio:1}
 .v43-market-name{font-size:.875rem}
}
@media (max-width:767px){
 .v43-market-name{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);padding:0;white-space:nowrap}
}
</style>
