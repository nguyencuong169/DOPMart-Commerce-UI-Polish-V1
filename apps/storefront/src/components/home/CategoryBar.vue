<script setup lang="ts">import {categories} from '../../stores/catalog';import {PANTRY_RITUALS} from '../../data/homeData';import {homeState} from '../../stores/home';import {actions} from '../../runtime/storefront';const props = defineProps<{ loading?: boolean }>();function pickCategory(id:string){homeState.category=homeState.category===id?null:id;homeState.ritual=null;}</script><template><section class="section-block" id="categories-bar">
  <div class="container">
    <div v-if="props.loading" class="category-skeleton">
      <div class="skeleton-row skeleton-category"></div>
    </div>
    <div v-else>
      <div class="category-row" id="category-list"><button v-for="c in categories" :key="c.id" class="cat-card" :class="{active:homeState.category===c.id}" @click="pickCategory(c.id)"><span class="cat-art" v-html="actions.getCategorySvg(c.id)"></span><span class="cat-label">{{c.name}}</span></button></div>
      <div aria-label="Gợi ý theo khung giờ văn phòng" class="pantry-rituals-ticker">
        <span class="pantry-ritual-label">
          <svg class="pantry-ritual-icon" fill="none" height="14" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="14" aria-hidden="true"><path d="M3 10h18V3a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v7zM3 14h18v5H3z"></path><rect height="11" width="3" x="4" y="7" rx="0.5"></rect><rect height="11" width="3" x="9" y="7" rx="0.5"></rect><rect height="11" width="3" x="14" y="7" rx="0.5"></rect><rect height="11" width="3" x="19" y="7" rx="0.5"></rect></svg>
          Nhịp pantry 8:30 – 17:30
        </span>
        <div class="pantry-marquee">
          <div class="pantry-marquee-inner">
            <span v-for="r in PANTRY_RITUALS" :key="r.id" class="pantry-marquee-item">{{ r.label }}</span>
            <span class="pantry-marquee-item">·</span>
            <span v-for="r in PANTRY_RITUALS" :key="`r-${r.id}`" class="pantry-marquee-item">{{ r.label }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</section></template>

<style scoped>
.pantry-ritual-icon {
  display: inline-block;
  vertical-align: middle;
  margin-right: var(--space-1);
  flex-shrink: 0;
}
</style>