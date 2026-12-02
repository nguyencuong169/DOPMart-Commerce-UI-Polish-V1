<script setup lang="ts">
import {ref,computed,onMounted,onUnmounted} from 'vue';
import {HERO_SLIDES} from '../../data/homeData';
import {checkoutState} from '../../stores/commerce';
import {actions} from '../../runtime/storefront';
import Basket from './BasketArtwork.vue'; import Combo from './ComboArtwork.vue'; import Brand from './BrandArtwork.vue'; import Delivery from './DeliveryArtwork.vue';
const props = defineProps<{ loading?: boolean }>();
const artwork=[Basket,Combo,Brand,Delivery]; const index=ref(0); const slide=computed(()=>HERO_SLIDES[index.value]!); const plain=(s:string)=>s.replace(/<[^>]+>/g,'');
function primary(){if(index.value===0)actions.scrollToSection('new-shelf');else if(index.value===1)actions.openCollection('Combo Tiết Kiệm','combo');else actions.switchView('catalog');}
function secondary(){if(index.value<2)actions.switchView('deals');else if(index.value===2)actions.switchView('account','overview');else actions.switchView('orders');}
let timer:ReturnType<typeof setInterval>; onMounted(()=>{timer=setInterval(()=>{if(checkoutState.view==='storefront')index.value=(index.value+1)%HERO_SLIDES.length},5500)});onUnmounted(()=>clearInterval(timer));
</script><template><section class="hero-section" id="hero-section" :style="{background: slide.bg}">
  <div class="container">
    <div v-if="props.loading" class="hero-skeleton">
      <div class="skeleton-row skeleton-hero"></div>
      <div class="skeleton-row skeleton-category"></div>
    </div>
    <div v-else class="hero-grid">
      <div id="hero-copy-slot" class="hero-enter hero-enter-2">
        <div class="hero-announce hero-enter hero-enter-1">
          <span class="announce-badge">DOP&nbsp;Mart</span>
          <span class="announce-divider">·</span>
          <span class="announce-text">Siêu thị đồ ăn vặt văn phòng — Giao nhanh 2 giờ</span>
        </div>
        <span class="hero-kicker">{{ index===1 ? 'Combo ưu đãi' : 'Sản phẩm mới' }}</span>
        <h1 class="hero-title"><span :style="index===3?{whiteSpace:'nowrap'}:{}">{{ plain(slide.titleMain) }}</span><br/>{{ slide.titleBreak }}<span class="hero-title-accent">{{ plain(slide.titleAccent) }}</span></h1>
        <p class="hero-sub line-clamp-2 hero-enter hero-enter-3">{{ slide.sub }}</p>
        <div class="hero-actions"><button class="btn-pill-primary" @click="primary">{{ slide.primaryLabel }}</button><button class="btn-pill-outline" @click="secondary">{{ slide.outlineLabel }}</button></div>
        <div class="hero-perks hero-enter hero-enter-4">
          <div class="hero-perk-item">
            <span class="hero-perk-icon">
              <svg fill="none" height="15" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="15">
                <rect height="13" rx="2" width="15" x="1" y="3"></rect>
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
                <circle cx="5.5" cy="18.5" r="2.5"></circle>
                <circle cx="18.5" cy="18.5" r="2.5"></circle>
              </svg>
            </span>
            <div>
              <div class="hero-perk-title">Giao nhanh</div>
              <div class="hero-perk-sub">trong 2 giờ</div>
            </div>
          </div>
          <div class="hero-perk-item">
            <span class="hero-perk-icon">
              <svg fill="none" height="15" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="15">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
                <line x1="7" x2="7.01" y1="7" y2="7"></line>
              </svg>
            </span>
            <div>
              <div class="hero-perk-title">Giá tốt</div>
              <div class="hero-perk-sub">mỗi ngày</div>
            </div>
          </div>
          <div class="hero-perk-item">
            <span class="hero-perk-icon">
              <svg fill="none" height="15" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="15">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <polyline points="9 12 11 14 15 10"></polyline>
              </svg>
            </span>
            <div>
              <div class="hero-perk-title">Thanh toán</div>
              <div class="hero-perk-sub">an toàn</div>
            </div>
          </div>
        </div>
      </div>
      <div class="hero-visual-col hero-enter hero-enter-5">
        <div class="hero-cutout-wrap" id="hero-basket-slot"><component :is="artwork[index]" /></div>
        <div aria-label="Slide indicator" class="hero-dots">
          <button v-for="(_,i) in HERO_SLIDES" :key="i" :aria-label="`Slide ${i+1}`" :aria-pressed="i===index" class="hero-dot" :class="{active:i===index}" @click="index=i"></button>
        </div>
      </div>
    </div>
  </div>
</section></template>