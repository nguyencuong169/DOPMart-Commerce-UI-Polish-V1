<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { ArrowRight } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import type { Product } from '../types';

const props=defineProps<{products:readonly Product[]}>();
const basket=useBrowseBasket();
const busy=ref(false);
const scenes = [
  { id:'sleepy', label:'Buồn ngủ', title:'Đánh thức\nbuổi chiều.', word:'TỈNH TÁO', sku:'sku-07617', category:'drinks' },
  { id:'deadline', label:'Chạy deadline', title:'Mát đầu,\ngõ tiếp.', word:'MÁT LẠNH', sku:'sku-00334', category:'candy' },
  { id:'hungry', label:'Đói bụng', title:'Cứu đói\ntrước giờ trưa.', word:'GIÒN RỤM', sku:'sku-12880', category:'snacks' },
  { id:'sweet', label:'Cần ngọt', title:'Một vốc dẻo,\nvui cả chiều.', word:'DẺO DẺO', sku:'sku-03188',category:'candy' },
] as const;
type MoodId = (typeof scenes)[number]['id'];
const selected = ref<MoodId>('sleepy');
const moodSection = ref<HTMLElement>();
const warmMoodArtwork = ref(false);
const visitedMoods = ref(new Set<MoodId>([selected.value]));
let warmObserver: IntersectionObserver | undefined;
const scene = computed(() => scenes.find(s=>s.id===selected.value)!);
const moodLayers = computed(() => scenes.map(s => {
  const product = props.products.find(p=>p.id===s.sku)
    ?? (s.id==='sweet'?props.products.find(p=>/zoo|jelly|kẹo dẻo/i.test(p.name)):undefined)
    ?? props.products.find(p=>p.category===s.category && (p.inventory?.availableQuantity ?? p.inventory?.quantity ?? 0)>0);
  const unit = product?.units?.find(u=>u.isDefault) ?? product?.units?.[0];
  const artwork = product && { ...product, imagePath:unit?.imagePath || product.imagePath };
  return { id:s.id, product, unit, artwork };
}));
const moodPick = computed(() => moodLayers.value.find(item=>item.id===selected.value)!);
const moodProduct = computed(() => moodPick.value.product);
const moodUnit = computed(() => moodPick.value.unit);
const moodArtwork = computed(() => moodPick.value.artwork);
function pickMood(id: MoodId) {
  if (selected.value === id) return;
  visitedMoods.value.add(id);
  selected.value = id;
}
function decodeMoodArtwork(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  void image.decode?.().catch(() => {/* Image component handles unavailable artwork. */});
}
function scheduleMoodWarmup() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!moodSection.value || connection?.saveData || !('IntersectionObserver' in window)) return;
  warmObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    warmMoodArtwork.value = true;
    warmObserver?.disconnect();
  }, { rootMargin:'420px 0px' });
  warmObserver.observe(moodSection.value);
}
const moodUnavailable = computed(() => !moodProduct.value || (moodProduct.value.inventory?.availableQuantity ?? moodProduct.value.inventory?.quantity ?? 0)<(moodUnit.value?.multiplier ?? 1));
const moodPrice = computed(() => formatMoney(moodUnit.value?.price ?? moodProduct.value?.price ?? 0));
async function addMood() {
  const item=moodProduct.value;
  if (!item||busy.value||basket.blocked.value||moodUnavailable.value) return;
  busy.value=true;
  try { await basket.add(item.id,1,moodUnit.value?.id); } finally { busy.value=false; }
}
onMounted(scheduleMoodWarmup);
onBeforeUnmount(()=>warmObserver?.disconnect());
</script>
<template>
    <section ref="moodSection" class="v2-mood v2-mood-zip" :data-tone="scene.id" aria-labelledby="v2-mood-title">
      <div class="v2-wordmark v2-zip-word" aria-hidden="true">
        <div class="track">
          <span v-for="copy in 2" :key="copy" class="giant">{{ scene.word }}</span>
        </div>
      </div>
      <div class="v2-wrap v2-mood-layout">
        <div class="v2-mood-copy">
          <p class="v2-kicker">SÂN KHẤU THEO MOOD · {{ scene.label }}</p>
          <h2 id="v2-mood-title" class="v2-mood-title">
            <span v-for="item in scenes" :key="item.id" :data-active="item.id===selected"
              :aria-hidden="item.id!==selected || undefined">{{ item.title }}</span>
          </h2>
          <p class="v2-mood-description">
            <span v-for="item in moodLayers" :key="item.id" :data-active="item.id===selected"
              :aria-hidden="item.id!==selected || undefined">{{ item.product ? item.product.name+' · '+(item.unit?.name || item.product.unit) : 'Chọn mood để tìm món hợp giờ nghỉ.' }}</span>
          </p>
          <div class="v2-mood-tabs" role="group" aria-label="Chọn mood">
            <button v-for="item in scenes" :key="item.id" type="button" :aria-pressed="selected===item.id" @click="pickMood(item.id)">{{ item.label }}</button>
          </div>
          <button v-if="moodProduct" class="v2-act" type="button" :disabled="busy||basket.blocked.value||moodUnavailable" @click="addMood">
            {{ moodUnavailable?'Tạm hết hàng':(basket.forGroup.value?'Thêm vào giỏ nhóm':'Thêm vào giỏ')+' · '+moodPrice }}
          </button>
          <RouterLink v-else class="v2-act" :to="{name:'catalog'}">Xem sản phẩm <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div class="v2-mood-art">
          <div class="v2-mood-showcase" :role="moodArtwork ? 'img' : undefined" :aria-label="moodArtwork?.name">
            <!-- Keep the layers mounted, as in the mock: selection, opacity and movement change on the same frame. -->
            <span v-for="item in moodLayers" :key="item.id" class="v2-mood-pack swap" :data-tone="item.id"
              :data-active="item.id===selected" aria-hidden="true">
              <template v-if="item.artwork && (warmMoodArtwork || visitedMoods.has(item.id))">
                <span class="breathe" />
                <ProductArtworkImage class="bob" :product="item.artwork" alt="" eager @load="decodeMoodArtwork" />
              </template>
            </span>
          </div>
          <span v-if="moodProduct" class="v2-price-sticker wobble"><strong>{{ moodPrice }}</strong><small>{{ moodUnit?.name || moodProduct.unit }}</small></span>
        </div>
      </div>
    </section>
</template>
