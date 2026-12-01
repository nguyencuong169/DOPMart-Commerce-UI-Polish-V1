<script setup lang="ts">import {categories} from '../../stores/catalog';import {PANTRY_RITUALS} from '../../data/homeData';import {homeState} from '../../stores/home';import {actions} from '../../runtime/storefront';function pickCategory(id:string){homeState.category=homeState.category===id?null:id;homeState.ritual=null;}function pickRitual(id:string){homeState.ritual=homeState.ritual===id?null:id;homeState.category=null;const r=PANTRY_RITUALS.find(x=>x.id===homeState.ritual);if(r)actions.showToast(r.toast);}</script><template><section class="section-block" id="categories-bar">
<div class="container">
<div class="category-row" id="category-list"><button v-for="c in categories" :key="c.id" class="cat-card" :class="{active:homeState.category===c.id}" @click="pickCategory(c.id)"><span class="cat-art" v-html="actions.getCategorySvg(c.id)"></span><span class="cat-label">{{c.name}}</span></button></div>
<div aria-label="Gợi ý theo khung giờ văn phòng" class="pantry-rituals-bar">
<span class="pantry-ritual-label">🏢 Nhịp pantry 8:30 – 17:30</span>
<div class="pantry-ritual-chips" id="pantry-ritual-chips"><button v-for="r in PANTRY_RITUALS" :key="r.id" class="pantry-chip" :class="{active:homeState.ritual===r.id}" @click="pickRitual(r.id)">{{r.label}}</button></div>
</div>
</div>
</section></template>