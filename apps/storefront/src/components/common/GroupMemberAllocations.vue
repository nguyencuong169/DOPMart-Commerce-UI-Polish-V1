<script setup lang="ts">
import { computed, onMounted, onUnmounted, nextTick, ref, useId, watch } from 'vue';
import { ChevronLeft, ChevronRight, ChevronDown, UsersRound, Package } from '@lucide/vue';
import CatalogProductArtwork from './CatalogProductArtwork.vue';
import HorizontalCarousel from './HorizontalCarousel.vue';
import { formatMoney } from '../../utils/formatMoney';
import { stageTone } from '@storefront-pack-tone';
import type { GroupMemberAllocation, GroupAllocationItem } from '../../services/customer';
import type { SellerOrderSummary } from '../../utils/v1SellerDisplay';

const props=defineProps<{
  members:GroupMemberAllocation[];
  ownerId?:string;
  viewerId?:string;
  source?:string|null;
  sellers?:SellerOrderSummary[];
}>();
const v3=__STOREFRONT_DESIGN__==='v3';
const v1=__STOREFRONT_DESIGN__==='v1';
const panelId=useId();
// Put the viewer's own share first, then the host, then preserve join order.
const ordered=computed(()=>[...props.members].sort((a,b)=>{
  const rank=(m:GroupMemberAllocation)=>m.customerId===props.viewerId?0:m.customerId===props.ownerId?1:2;
  return rank(a)-rank(b);
}));
// Independent panels, with the viewer's own share open initially. Overrides
// survive realtime refreshes; no opening a colleague's panel closes another.
const expansion=ref(new Map<string,boolean>());
const firstOpen=computed(()=>ordered.value.find(m=>m.customerId===props.viewerId)?.memberId??ordered.value[0]?.memberId);
function isExpanded(m:GroupMemberAllocation){return expansion.value.get(m.memberId)??m.memberId===firstOpen.value;}
function toggleMember(m:GroupMemberAllocation){expansion.value.set(m.memberId,!isExpanded(m));}
const itemCount=computed(()=>props.members.reduce((n,m)=>n+m.items.reduce((s,i)=>s+i.quantity,0),0));
const count=(m:GroupMemberAllocation)=>m.items.reduce((n,i)=>n+i.quantity,0);
const initial=(name:string)=>Array.from(name.trim().split(/\s+/).at(-1)||'?')[0]?.toLocaleUpperCase('vi');
function artwork(i:GroupAllocationItem) {
  return {id:i.productId,name:i.productName,unit:i.unitName??'',imagePath:i.imagePath,category:i.comboId?'combo':undefined};
}
function itemStyle(i:GroupAllocationItem) {
  return v3 && !i.comboId ? stageTone(artwork(i)) : undefined;
}
function cancelled(i:GroupAllocationItem) {
  return !!i.sellerOrderId && props.sellers?.some(s=>s.id===i.sellerOrderId && s.status==='cancelled');
}
const rail=ref<HTMLElement>();
const overflow=ref(false),canPrev=ref(false),canNext=ref(false);
function updateRail(){
  const el=rail.value;if(!el)return;
  overflow.value=el.scrollWidth>el.clientWidth+2;
  canPrev.value=el.scrollLeft>2;
  canNext.value=el.scrollLeft+el.clientWidth<el.scrollWidth-2;
}
function scrollByCard(direction:number){
  const el=rail.value;if(!el)return;
  const card=el.querySelector<HTMLElement>('.gma-member');
  const gap=parseFloat(getComputedStyle(el).columnGap)||0;
  el.scrollBy({left:direction*((card?.getBoundingClientRect().width??el.clientWidth)+gap),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
let observer:ResizeObserver|undefined;
onMounted(()=>{
  if(rail.value){observer=new ResizeObserver(updateRail);observer.observe(rail.value);}
  updateRail();
});
onUnmounted(()=>observer?.disconnect());
watch(ordered,async()=>{await nextTick();updateRail();});
</script>

<template>
  <section class="gma" :class="{'gma-v3':v3}" data-testid="group-member-allocations" aria-label="Sản phẩm theo thành viên">
    <header class="gma-header">
      <div>
        <h2><UsersRound :size="21" aria-hidden="true"/> Sản phẩm theo thành viên</h2>
        <p>{{members.length}} thành viên · {{itemCount}} đơn vị đã đặt</p>
      </div>
      <div v-if="!v1&&overflow" class="gma-controls" aria-label="Xem thêm thành viên">
        <button type="button" aria-label="Thành viên trước" :disabled="!canPrev" @click="scrollByCard(-1)"><ChevronLeft :size="19" aria-hidden="true"/></button>
        <button type="button" aria-label="Thành viên tiếp theo" :disabled="!canNext" @click="scrollByCard(1)"><ChevronRight :size="19" aria-hidden="true"/></button>
      </div>
    </header>
    <p v-if="source==='legacy'" class="gma-note">Đơn cũ · phân chia từ dữ liệu nhóm đã lưu. Chỉ hiển thị giá khi đối chiếu được với đơn hàng.</p>
    <div v-if="v1" class="gma-v1-list" aria-label="Danh sách phần hàng của từng thành viên">
      <article v-for="(m,index) in ordered" :key="m.memberId" class="gma-member gma-v1-member"
        :data-own="m.customerId===viewerId" :data-host="m.customerId===ownerId"
        :data-expanded="isExpanded(m)" :aria-label="'Phần hàng của '+m.customerName">
        <button type="button" class="gma-person gma-v1-toggle" :aria-expanded="isExpanded(m)"
          :aria-controls="panelId+'-member-'+index" @click="toggleMember(m)">
          <span class="gma-avatar" aria-hidden="true">{{initial(m.customerName)}}</span>
          <span class="gma-person-copy">
            <span class="gma-v1-name"><strong>{{m.customerName}}</strong><span v-if="m.customerId===viewerId" class="gma-self">Bạn</span></span>
            <small>{{m.customerId===ownerId?'Trưởng nhóm':'Thành viên'}} · {{count(m)}} đơn vị</small>
          </span>
          <span class="gma-v1-total">
            <small v-if="m.subtotal!=null">Tạm tính</small>
            <strong v-if="m.subtotal!=null">{{formatMoney(m.subtotal)}}</strong>
            <small v-else>Chưa đối chiếu giá</small>
          </span>
          <ChevronDown class="gma-v1-chevron" :size="20" aria-hidden="true"/>
        </button>
        <div :id="panelId+'-member-'+index" v-show="isExpanded(m)" class="gma-v1-body">
          <HorizontalCarousel v-if="isExpanded(m)&&m.items.length" :label="'Sản phẩm của '+m.customerName" track-class="gma-v1-product-track">
            <div v-for="(i,j) in m.items" :key="i.groupItemId || i.productId+':'+i.unitId+':'+j" class="gma-v1-item" :data-cancelled="cancelled(i)">
              <span class="gma-v1-media">
                <span v-if="i.components?.length" class="gma-v1-combo-art" :data-count="i.components.length">
                  <CatalogProductArtwork v-for="(c,k) in i.components.slice(0,4)" :key="k" class="product-img" :product="{id:c.productId,name:c.productName,unit:c.unitName??'',imagePath:c.imagePath}" alt="" eager />
                </span>
                <Package v-else-if="i.comboId" :size="34" aria-hidden="true"/>
                <CatalogProductArtwork v-else class="product-img" :product="artwork(i)" alt="" eager />
              </span>
              <div class="gma-v1-copy">
                <strong class="gma-v1-product-name">{{i.productName}}</strong>
                <small>{{i.unitName || (i.comboId?'Combo':'Đơn vị')}}</small>
                <small v-if="i.sellerStoreId && i.sellerName">{{i.sellerName}}</small>
                <small v-if="cancelled(i)" class="gma-cancelled">Phần đơn đã hủy</small>
                <small v-if="i.metadataAtSale===false">Thông tin đơn cũ chưa đối chiếu đủ</small>
              </div>
              <ul v-if="i.components?.length" class="gma-v1-parts" aria-label="Sản phẩm thành phần trong combo">
                <li v-for="(c,k) in i.components" :key="c.productId+':'+k"><span>{{c.productName}}<small v-if="c.unitName"> · {{c.unitName}}</small></span><strong>×{{c.quantity}}</strong></li>
              </ul>
              <div class="gma-v1-equation" :aria-label="'Số lượng '+i.quantity">
                <template v-if="i.unitPrice!=null">
                  <span>{{formatMoney(i.unitPrice)}} × {{i.quantity}}</span>
                  <strong>= {{formatMoney(i.unitPrice*i.quantity)}}</strong>
                </template>
                <template v-else><span>SL {{i.quantity}}</span><small>Chưa có giá lúc đặt</small></template>
              </div>
            </div>
          </HorizontalCarousel>
          <div v-else-if="isExpanded(m)" class="gma-empty"><Package :size="23" aria-hidden="true"/><span>Không có món trong đơn</span></div>
        </div>
      </article>
    </div>
    <div v-else ref="rail" class="gma-rail" :style="{'--gma-columns':Math.max(1,Math.min(members.length,4))}"
      aria-label="Danh sách phần hàng của từng thành viên" :tabindex="overflow?0:undefined" @scroll.passive="updateRail">
      <article v-for="(m,index) in ordered" :key="m.memberId" class="gma-member"
        :data-own="m.customerId===viewerId" :data-host="m.customerId===ownerId"
        :aria-label="'Phần hàng của '+m.customerName">
        <header class="gma-person">
          <div class="gma-avatar" aria-hidden="true">{{initial(m.customerName)}}</div>
          <div class="gma-person-copy">
            <strong>{{m.customerName}}</strong>
            <small>{{m.customerId===ownerId?'Trưởng nhóm':'Thành viên'}} · {{count(m)}} đơn vị</small>
          </div>
          <span v-if="m.customerId===viewerId" class="gma-self">Bạn</span>
          <span v-else class="gma-index" aria-hidden="true">{{String(index+1).padStart(2,'0')}}</span>
        </header>
        <ul v-if="m.items.length" class="gma-lines">
          <li v-for="(i,j) in m.items" :key="i.groupItemId || i.productId+':'+i.unitId+':'+j"
            class="gma-line" :data-cancelled="cancelled(i)">
            <span class="gma-art" :data-v2-tone="v3&&!i.comboId?'pack':undefined" :style="itemStyle(i)">
              <span v-if="i.components?.length" class="gma-combo-art" :data-count="i.components.length">
                <CatalogProductArtwork v-for="(c,k) in i.components.slice(0,4)" :key="k" :product="{id:c.productId,name:c.productName,unit:c.unitName??'',imagePath:c.imagePath}" alt="" eager />
              </span>
              <Package v-else-if="i.comboId" :size="25" aria-hidden="true"/>
              <CatalogProductArtwork v-else :product="artwork(i)" alt="" eager />
            </span>
            <div class="gma-item-copy">
              <strong>{{i.productName}}</strong>
              <small>{{i.unitName || (i.comboId?'Combo':'Đơn vị')}}</small>
              <small v-if="i.sellerStoreId && i.sellerName">{{i.sellerName}}</small>
              <small v-if="cancelled(i)" class="gma-cancelled">Phần đơn đã hủy</small>
              <strong v-if="i.unitPrice!=null" class="gma-line-price">{{formatMoney(i.unitPrice*i.quantity)}}</strong><small v-if="i.metadataAtSale===false">Thông tin đơn cũ chưa đối chiếu đủ</small>
            </div>
            <span class="gma-qty" :aria-label="'Số lượng '+i.quantity">SL {{i.quantity}}</span>
            <ul v-if="i.components?.length" class="gma-combo-list" aria-label="Sản phẩm thành phần trong combo">
              <li v-for="(c,k) in i.components" :key="c.productId+':'+k"><span>{{c.productName}}<small v-if="c.unitName"> · {{c.unitName}}</small></span><strong>×{{c.quantity}}</strong></li>
            </ul>
          </li>
        </ul>
        <div v-else class="gma-empty"><Package :size="23" aria-hidden="true"/><span>Không có món trong đơn</span></div>
        <footer v-if="m.subtotal!=null" class="gma-subtotal">
          <span>Tạm tính</span><strong>{{formatMoney(m.subtotal)}}</strong>
        </footer>
      </article>
    </div>
    <p v-if="members.some(m=>m.subtotal!=null)" class="gma-note">Tạm tính theo món lúc đặt, chưa phân bổ ưu đãi và phí giao của cả nhóm.</p>
  </section>
</template>

<style scoped>
.gma { min-width:0;max-width:100%;display:grid;gap:14px;color:var(--commerce-ink); }
.gma-header { display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0; }
.gma-header h2 { display:flex;align-items:center;gap:8px;margin:0;font:var(--commerce-panel-title-font);line-height:1.35; }
.gma-header h2 svg { flex:none;color:var(--commerce-action); }
.gma-header p,.gma-note { margin:4px 0 0;color:var(--commerce-muted);font-size:.82rem;line-height:1.45; }
.gma-controls { display:flex;gap:6px;flex:none; }
.gma-controls button { width:44px;height:44px;display:grid;place-items:center;border:1px solid var(--commerce-field-line);border-radius:var(--commerce-control-radius);background:var(--commerce-paper);color:var(--commerce-ink);cursor:pointer; }
.gma-controls button:disabled { opacity:.5;cursor:not-allowed; }
.gma-controls button:not(:disabled):hover { border-color:var(--commerce-action);color:var(--commerce-action); }
.gma-rail { display:grid;grid-auto-flow:column;grid-auto-columns:min(100%,max(242px,calc((100% - (var(--gma-columns) - 1) * 12px) / var(--gma-columns))));align-items:stretch;gap:12px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scroll-padding-inline:2px;scrollbar-width:thin;padding:2px 2px 10px;max-width:100%;min-width:0; }
.gma-rail:focus-visible,.gma-controls button:focus-visible { outline:2px solid var(--commerce-focus);outline-offset:2px; }
.gma-member { display:grid;grid-template-rows:auto 1fr auto;align-content:start;min-width:0;scroll-snap-align:start;border:1px solid var(--commerce-line);border-radius:var(--commerce-panel-radius);background:var(--commerce-paper);overflow:hidden; }
/* Real border stays visible above all child backgrounds, including the tinted header. */
.gma-member[data-own="true"] { border:2px solid var(--commerce-action);box-shadow:none; }
.gma-person { display:flex;align-items:center;gap:9px;min-width:0;padding:13px 12px;border-bottom:1px solid var(--commerce-line);background:var(--commerce-neutral); }
.gma-member[data-own="true"] .gma-person { background:var(--commerce-action-soft); }
.gma-avatar { display:grid;place-items:center;width:38px;height:38px;flex:none;border-radius:50%;background:var(--commerce-paper);color:var(--commerce-action);font-weight:800; }
.gma-person-copy { display:grid;gap:3px;min-width:0;flex:1; }
.gma-person-copy strong { font-size:.95rem;line-height:1.3;overflow-wrap:anywhere; }
.gma-person-copy small { color:var(--commerce-muted);font-size:.75rem;line-height:1.35; }
.gma-self { font-size:.73rem;font-weight:800;color:var(--commerce-action);padding:4px 7px;border-radius:var(--commerce-control-radius);background:var(--commerce-paper);flex:none; }
.gma-index { color:var(--commerce-muted);font-size:.75rem;font-variant-numeric:tabular-nums; }
.gma-lines { list-style:none;margin:0;padding:0 12px;align-content:start; }
.gma-line { display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:9px;align-items:start;padding:12px 0;border-bottom:1px solid var(--commerce-line);min-width:0; }
.gma-line:last-child { border-bottom:0; }
.gma-art { display:grid;place-items:center;width:52px;height:60px;border-radius:var(--commerce-media-radius);background:var(--commerce-neutral);overflow:hidden; }
.gma-art :deep(img) { width:100%;height:100%;object-fit:contain;padding:3px; }
.gma-art :deep(.artwork-empty) { min-block-size:0; }
.gma-combo-art { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;height:100%;align-items:center;overflow:hidden; }
.gma-combo-art :deep(img) { min-height:0;max-height:30px; }
.gma-combo-list { list-style:none;grid-column:1/-1;display:grid;gap:6px;margin:0;padding:8px 0 0 9px;border-inline-start:2px solid var(--commerce-line);font-size:.75rem;color:var(--commerce-muted); }
.gma-combo-list li { display:flex;justify-content:space-between;gap:6px;align-items:start; }
.gma-combo-list strong { white-space:nowrap; }
.gma-combo-list small { font-size:.72rem; }
.gma-art :deep(.artwork-empty svg) { width:22px;height:22px; }
.gma-item-copy { display:grid;gap:4px;min-width:0;align-self:center; }
.gma-item-copy strong { font-size:.84rem;line-height:1.4;overflow-wrap:anywhere; }
.gma-item-copy small { color:var(--commerce-muted);font-size:.74rem;line-height:1.35;overflow-wrap:anywhere; }
.gma-item-copy .gma-line-price { font-size:.85rem;font-variant-numeric:tabular-nums; }
.gma-item-copy .gma-cancelled { color:var(--commerce-action);font-weight:800; }
.gma-qty { align-self:center;font-size:.8rem;font-variant-numeric:tabular-nums;font-weight:750;background:var(--commerce-neutral);border-radius:var(--commerce-control-radius);padding:4px 6px;white-space:nowrap; }
.gma-empty { display:flex;gap:8px;align-items:center;justify-content:center;padding:20px 12px;color:var(--commerce-muted);font-size:.82rem;text-align:center; }
.gma-subtotal { display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px;border-top:1px solid var(--commerce-line);font-size:.82rem; }
.gma-subtotal strong { color:var(--commerce-action);font-size:1rem;font-variant-numeric:tabular-nums;white-space:nowrap; }
/* V1: member accordion with a read-only product shelf, never the live cart card. */
.gma-v1-list { display:grid;gap:10px;min-width:0; }
.gma-v1-member { display:block; }
.gma-v1-member .gma-v1-toggle { display:grid;grid-template-columns:38px minmax(0,1fr) max-content 20px;align-items:center;justify-items:start;box-sizing:border-box;width:100%;max-width:100%;min-width:0;min-height:64px;border:0;background:var(--commerce-paper);text-align:start;font:inherit;cursor:pointer;color:inherit;gap:10px;padding:10px 14px; }
.gma-v1-member[data-own="true"] .gma-v1-toggle { background:var(--commerce-action-soft); }
.gma-v1-toggle > .gma-person-copy { display:grid;justify-items:start;text-align:start;min-width:0;width:100%; }
.gma-v1-toggle > .gma-avatar { justify-self:start; }
.gma-v1-member[data-expanded="true"] .gma-v1-toggle { border-bottom:1px solid var(--commerce-line); }
.gma-v1-toggle:hover { background:var(--commerce-neutral); }
.gma-v1-toggle:focus-visible { outline:2px solid var(--commerce-focus);outline-offset:-4px; }
.gma-v1-name { display:flex;justify-content:flex-start;align-items:center;gap:7px;flex-wrap:wrap;min-width:0;text-align:start; }
.gma-v1-name .gma-self { padding:2px 6px; }
.gma-v1-toggle > .gma-v1-total { display:grid;justify-items:end;justify-self:end;gap:2px;min-width:0;text-align:end; }
.gma-v1-total small { font-size:.73rem;color:var(--commerce-muted); }
.gma-v1-total strong { font-size:clamp(.96rem,1.2vw,1.12rem);font-variant-numeric:tabular-nums;color:var(--commerce-action);white-space:nowrap; }
.gma-v1-chevron { justify-self:end;flex:none;color:var(--commerce-muted);transition:transform .18s ease; }
.gma-v1-member[data-expanded="true"] .gma-v1-chevron { transform:rotate(180deg); }
.gma-v1-body { min-width:0;padding:12px 14px 4px; }
.gma-v1-list :deep(.gma-v1-product-track) { gap:12px;scrollbar-width:thin; }
.gma-v1-list :deep(.gma-v1-product-track::-webkit-scrollbar) { display:block;height:4px; }
.gma-v1-list :deep(.gma-v1-product-track > .gma-v1-item) { flex:0 0 clamp(168px,12.5vw,204px);width:clamp(168px,12.5vw,204px); }
.gma-v1-list :deep(.dop-carousel-nav) { width:44px;height:44px; }
.gma-v1-list :deep(.dop-carousel-nav--next) { right:0; }
.gma-v1-list :deep(.dop-carousel-nav--prev) { left:0; }
.gma-v1-item { display:flex;flex-direction:column;gap:8px;min-width:0;border:1px solid var(--commerce-line);border-radius:var(--commerce-card-radius);background:var(--commerce-paper);padding:10px;overflow:hidden; }
.gma-v1-media { display:grid;place-items:center;width:100%;aspect-ratio:1 / .96;padding:10px;border-radius:var(--commerce-media-radius);overflow:hidden;background:var(--commerce-media-bg); }
.gma-v1-media :deep(img) { width:100%;height:100%;object-fit:contain;object-position:center;min-width:0;min-height:0; }
.gma-v1-media :deep(.artwork-empty) { min-block-size:0; }
.gma-v1-combo-art { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);width:100%;height:100%;overflow:hidden;align-items:center; }
.gma-v1-combo-art[data-count="1"] { grid-template-columns:minmax(0,1fr); }
.gma-v1-combo-art[data-count="3"] { grid-template-columns:repeat(3,minmax(0,1fr)); }
.gma-v1-copy { display:grid;gap:3px;min-width:0; }
.gma-v1-product-name { font-size:.88rem;line-height:1.35;font-weight:650;overflow-wrap:anywhere; }
.gma-v1-copy small,.gma-v1-parts small { font-size:.74rem;line-height:1.35;color:var(--commerce-muted);overflow-wrap:anywhere; }
.gma-v1-copy .gma-cancelled { color:var(--commerce-action);font-weight:750; }
.gma-v1-parts { list-style:none;margin:0;padding:6px 0 0;display:grid;gap:5px;border-top:1px solid var(--commerce-line);font-size:.73rem; }
.gma-v1-parts li { display:flex;justify-content:space-between;gap:5px;overflow-wrap:anywhere; }
.gma-v1-parts strong { flex:none;white-space:nowrap; }
.gma-v1-equation { margin-top:auto;padding-top:7px;border-top:1px solid var(--commerce-line);display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:2px 4px;line-height:1.4;font-variant-numeric:tabular-nums; }
.gma-v1-equation span,.gma-v1-equation small { font-size:.76rem;color:var(--commerce-muted); }
.gma-v1-equation strong { font-size:.88rem;color:var(--commerce-action);white-space:nowrap; }
@media(max-width:767px) {
  .gma-v1-member .gma-v1-toggle { grid-template-columns:32px minmax(0,1fr) max-content 18px;gap:8px;padding:10px; }
  .gma-v1-toggle .gma-avatar { width:32px;height:32px; }
  .gma-v1-body { padding:10px 10px 2px; }
  .gma-v1-list :deep(.gma-v1-product-track) { gap:8px; }
  .gma-v1-list :deep(.gma-v1-product-track > .gma-v1-item) { flex:0 0 min(176px,max(144px,calc((100% - 8px) / 2)));width:min(176px,max(144px,calc((100% - 8px) / 2))); }
  .gma-v1-item { padding:8px; }
  .gma-v1-media { padding:8px; }
}
@media(prefers-reduced-motion:reduce) { .gma-v1-chevron { transition:none; } }
.gma-v3 .gma-header h2 { color:var(--v2-stage-navy);font-size:var(--v3-type-panel); }
.gma-v3 .gma-member { border-color:var(--v2-stage-line);border-radius:var(--v2-stage-radius-panel); }
.gma-v3 .gma-member[data-own="true"] { border-color:var(--v2-stage-navy);box-shadow:inset 0 0 0 1px var(--v2-stage-navy); }
.gma-v3 .gma-person { background:var(--v2-stage-cream); }
.gma-v3 .gma-member[data-own="true"] .gma-person { background:var(--v2-stage-navy);color:var(--v2-stage-cream); }
.gma-v3 .gma-member[data-own="true"] .gma-person strong,.gma-v3 .gma-member[data-own="true"] .gma-person small { color:var(--v2-stage-cream); }
.gma-v3 .gma-avatar { background:var(--v2-stage-cream);color:var(--v2-stage-navy); }
.gma-v3 .gma-self { color:var(--v2-stage-navy);background:var(--v2-stage-cream);border-radius:var(--v2-stage-radius-pill); }
.gma-v3 .gma-art { background:var(--v2-tone-paper,var(--v2-stage-cream-dark)); }
.gma-v3 .gma-subtotal strong { color:var(--v2-stage-navy); }
@media(max-width:560px) {
  .gma-rail { grid-auto-columns:min(100%,max(238px,86%)); }
  .gma-header h2 { font-size:1rem; }
  .gma-header { gap:5px; }
  .gma-controls { gap:3px; }
}
</style>
