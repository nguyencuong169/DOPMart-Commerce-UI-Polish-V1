<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { ArrowRight, Pause, Play } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import MotionTrack from './MotionTrack.vue';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import type { Product } from '../types';
import { pickMoodProduct, stageArtwork, stageBasketState, stageUnit } from './stageMerchandising';

const props=defineProps<{products:readonly Product[]; paused?:boolean}>();
const emit=defineEmits<{ 'toggle-motion': [] }>();
const basket=useBrowseBasket();
const busy=ref(false);
const scenes = [
  { id:'sleepy', color:'yellow', label:'Buồn ngủ', title:'Đánh thức\nbuổi chiều.', word:'TỈNH TÁO', sku:'sku-07617', category:'drinks' },
  { id:'deadline', color:'purple', label:'Chạy deadline', title:'Mát đầu,\ngõ tiếp.', word:'MÁT LẠNH', sku:'sku-00334', category:'candy' },
  { id:'hungry', color:'orange', label:'Đói bụng', title:'Cứu đói\ntrước giờ trưa.', word:'GIÒN RỤM', sku:'sku-12880', category:'snacks' },
  { id:'sweet', color:'sun', label:'Cần ngọt', title:'Một vốc dẻo,\nvui cả chiều.', word:'DẺO DẺO', sku:'sku-03188',category:'candy' },
] as const;
type MoodId = (typeof scenes)[number]['id'];
const selected = ref<MoodId>('sleepy');
const moodSection = ref<HTMLElement>();
const warmMoodArtwork = ref(false);
const visitedMoods = ref(new Set<MoodId>([selected.value]));
let warmObserver: IntersectionObserver | undefined;
const backdrop = ref<HTMLElement>();
let colorAnimation: Animation | undefined;
let colorFlight: { from: string; to: string } | undefined;
const sceneColor = (id:MoodId) => 'var(--v2-stage-'+scenes.find(scene=>scene.id===id)!.color+')';

function fadeSceneColor(fromId: MoodId, toId: MoodId) {
  const target=backdrop.value;
  const next=sceneColor(toId);
  let old=sceneColor(fromId);
  const progress=colorAnimation?.effect?.getComputedTiming().progress ?? 0;
  if (colorFlight) {
    if (progress <= 0) old=colorFlight.from;
    else if (progress < 1) {
      const color='color-mix(in srgb, '+colorFlight.from+' '+(100-100*progress)+'%, '+colorFlight.to+')';
      if (CSS.supports('background-color',color)) old=color;
    }
  }
  colorAnimation?.cancel();
  colorAnimation=undefined;
  colorFlight=undefined;
  if (props.paused || !target || !target.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // New stage is a solid CSS color below. Only the surface with the outgoing
  // color fades out: no per-frame painting or blending of the entire section.
  target.style.backgroundColor=old;
  colorFlight={from:old,to:next};
  const animation=target.animate([{opacity:1},{opacity:0}],{duration:300,easing:'cubic-bezier(.16,1,.3,1)'});
  colorAnimation=animation;
  animation.onfinish=()=>{if(colorAnimation===animation){colorAnimation=undefined;colorFlight=undefined;}};
}

const scene = computed(() => scenes.find(s=>s.id===selected.value)!);
const moodLayers = computed(() => scenes.map(s => {
  const product = pickMoodProduct(props.products, s);
  const unit = product ? stageUnit(product) : undefined;
  const artwork = product ? stageArtwork(product) : undefined;
  return { id:s.id, product, unit, artwork };
}));
const moodPick = computed(() => moodLayers.value.find(item=>item.id===selected.value)!);
const moodProduct = computed(() => moodPick.value.product);
const moodUnit = computed(() => moodPick.value.unit);
const moodArtwork = computed(() => moodPick.value.artwork);
function pickMood(id: MoodId) {
  if (selected.value === id) return;
  fadeSceneColor(selected.value,id);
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
const moodUnavailable = computed(() => !moodProduct.value || stageBasketState(moodProduct.value, basket.lines.value).atLimit);
watch(() => props.paused, paused => { if (paused) { colorAnimation?.cancel(); colorAnimation=undefined; colorFlight=undefined; } });
const moodPrice = computed(() => formatMoney(moodUnit.value?.price ?? moodProduct.value?.price ?? 0));
async function addMood() {
  const item=moodProduct.value;
  if (!item||busy.value||basket.blocked.value||moodUnavailable.value) return;
  busy.value=true;
  try { await basket.add(item.id,1,moodUnit.value?.id); } finally { busy.value=false; }
}
onMounted(scheduleMoodWarmup);
onBeforeUnmount(()=>{warmObserver?.disconnect();colorAnimation?.cancel();});
</script>
<template>
    <section ref="moodSection" class="v2-mood" :data-tone="scene.id" aria-labelledby="v2-mood-title">
      <span ref="backdrop" class="v2-mood-backdrop" aria-hidden="true" />
      <MotionTrack v-for="item in scenes" :key="item.id" class="v2-wordmark v2-mood-word"
        :data-active="selected===item.id" :text="item.word" />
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
          <button class="v2-motion-toggle" type="button" :aria-pressed="paused" aria-label="Tạm dừng hiệu ứng sân khấu" @click="emit('toggle-motion')"><Play v-if="paused" :size="16" aria-hidden="true"/><Pause v-else :size="16" aria-hidden="true"/>{{ paused ? 'Tiếp tục hiệu ứng' : 'Dừng hiệu ứng' }}</button>
          <div class="v2-mood-tabs" role="group" aria-label="Chọn mood">
            <button v-for="item in scenes" :key="item.id" type="button" :aria-pressed="selected===item.id" @click="pickMood(item.id)">{{ item.label }}</button>
          </div>
          <button v-if="moodProduct" class="v2-act" type="button" :disabled="busy||basket.blocked.value||moodUnavailable" @click="addMood">
            {{ moodUnavailable?'Đã đạt giới hạn':(basket.forGroup.value?'Thêm vào giỏ nhóm':'Thêm vào giỏ')+' · '+moodPrice }}
          </button>
          <RouterLink v-else class="v2-act" :to="{name:'catalog'}">Xem sản phẩm <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
        </div>
        <div class="v2-mood-art">
          <div class="v2-mood-showcase" :role="moodArtwork ? 'img' : undefined" :aria-label="moodArtwork?.name">
            <!-- Keep the layers mounted, as in the mock: selection, opacity and movement change on the same frame. -->
            <span v-for="item in moodLayers" :key="item.id" class="v2-mood-pack" :data-tone="item.id"
              :data-active="item.id===selected" aria-hidden="true">
              <span v-if="item.artwork && (warmMoodArtwork || visitedMoods.has(item.id))" class="v2-mood-float">
                <ProductArtworkImage :product="item.artwork" alt="" eager responsive-sizes="(min-width: 1024px) 520px, (min-width: 640px) 430px, 50vw" @load="decodeMoodArtwork" />
              </span>
            </span>
          </div>
          <span v-if="moodProduct" class="v2-price-sticker"><strong>{{ moodPrice }}</strong><small>{{ moodUnit?.name || moodProduct.unit }}</small></span>
        </div>
      </div>
    </section>
</template>
