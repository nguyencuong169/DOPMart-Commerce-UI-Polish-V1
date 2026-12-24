<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { Tag } from "@lucide/vue";
import { products, loadProducts, loadCombos } from "../../stores/catalog";
import CatalogProductArtwork from "../common/CatalogProductArtwork.vue";
import ProductArtworkImage from "../common/ProductArtworkImage.vue";
import { actions } from "../../runtime/storefront";

type CarouselSlide = {
  id: string;
  title: string;
  sub: string;
  label: string;
  action: () => void;
  tone: "cream" | "peach" | "red";
};

const slides: CarouselSlide[] = [
  {
    id: "combo",
    title: "Combo Tiết Kiệm",
    sub: "Mua theo combo, tiết kiệm hơn mỗi ngày.",
    label: "Xem combo →",
    action: () => actions.openCollection("Combo Tiết Kiệm", "combo"),
    tone: "red",
  },
  {
    id: "sale",
    title: "Ưu đãi tuần này",
    sub: "Giảm đến 30% – danh sách sản phẩm hot, ưu đãi có hạn.",
    label: "Lấy mã →",
    action: () => actions.openCollection("Ưu đãi tuần này", "sale"),
    tone: "peach",
  },
  {
    id: "new",
    title: "Sản phẩm mới trên kệ",
    sub: "Cập nhật những món vừa có tại DOP Mart.",
    label: "Khám phá →",
    action: () => actions.openCollection("Sản phẩm mới trên kệ", "new"),
    tone: "cream",
  },
];

const comboProduct = computed(() => products.find(product => product.category === "combo") ?? null);
const newProduct = computed(() => products.find(product => product.isNew) ?? null);
onMounted(() => {
  void loadProducts();
  void loadCombos();
});

const current = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const activeSlide = computed(() => slides[current.value]);
const slideBg = computed(() => {
  const t = activeSlide.value.tone;
  return t === "red"
    ? "linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)"
    : t === "peach"
    ? "linear-gradient(135deg, var(--accent-soft) 0%, var(--primary-tint) 100%)"
    : "linear-gradient(135deg, var(--primary-tint) 0%, var(--accent-soft) 100%)";
});

function nextSlide() {
  current.value = (current.value + 1) % slides.length;
}
function prevSlide() {
  current.value = (current.value - 1 + slides.length) % slides.length;
}
function goToSlide(i: number) {
  current.value = i;
}
function startTimer() {
  if (timer || document.hidden) return;
  timer = setInterval(nextSlide, 5000);
}
function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}
function handleVisibility() {
  if (document.hidden) stopTimer();
  else startTimer();
}
onMounted(() => {
  startTimer();
  document.addEventListener("visibilitychange", handleVisibility);
});
onBeforeUnmount(() => {
  stopTimer();
  document.removeEventListener("visibilitychange", handleVisibility);
});
</script>
<template>
  <section class="section-block" id="promo-carousel" aria-labelledby="promo-carousel-heading">
    <div class="container">
      <h2 id="promo-carousel-heading" class="visually-hidden">Ưu đãi cửa hàng</h2>
      <div class="carousel-wrap" @mouseenter="stopTimer" @mouseleave="startTimer">
        <div
          v-for="s in slides"
          :key="s.id"
          class="carousel-slide"
          :class="{ active: current === slides.indexOf(s) }"
          :style="{ background: slideBg }"
        >
          <div class="carousel-content">
            <span class="carousel-kicker">DOP Mart · Ưu đãi</span>
            <h3 class="carousel-title">{{ s.title }}</h3>
            <p class="carousel-sub">{{ s.sub }}</p>
            <button class="btn-pill-primary carousel-cta" @click="s.action" :aria-label="s.label">
              {{ s.label }}
            </button>
          </div>
          <div class="carousel-art">
            <CatalogProductArtwork v-if="s.id === 'combo' && comboProduct" :product="comboProduct" eager />
            <ProductArtworkImage v-else-if="s.id === 'new' && newProduct" :product="newProduct" eager />
            <Tag v-else :size="112" :stroke-width="1.25" aria-hidden="true" />
          </div>
        </div>

        <button
          class="carousel-nav carousel-prev"
          @click="prevSlide"
          :aria-label="`Slide trước (${current})`"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button
          class="carousel-nav carousel-next"
          @click="nextSlide"
          :aria-label="`Slide kế tiếp (${current + 2})`"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>

        <div class="carousel-dots" aria-label="Chọn slide">
          <button
            v-for="(_, i) in slides"
            :key="i"
            class="carousel-dot"
            :class="{ active: current === i }"
            :aria-label="`Slide ${i + 1}`"
            :aria-pressed="current === i"
            @click="goToSlide(i)"
          ></button>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.carousel-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  isolation: isolate;
}
.carousel-slide {
  position: relative;
  border-radius: var(--radius-xl);
  padding: var(--promo-card-padding);
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
  min-height: var(--promo-card-min-height);
  box-shadow: var(--shadow-card);
  border: 1px solid var(--border-hairline);
  overflow: hidden;
  transition: transform var(--motion-normal) var(--ease-out), box-shadow var(--motion-normal) var(--ease-out);
}
.carousel-slide.active {
  z-index: 2;
  box-shadow: var(--shadow-card-hover);
}
@media (min-width: 768px) {
  .carousel-slide {
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: var(--space-5-5);
    min-height: var(--promo-card-min-height);
  }
}
.carousel-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  color: var(--text-inverse);
  z-index: 1;
}
.carousel-slide.red .carousel-content,
.carousel-slide.peach .carousel-content {
  color: var(--bg-surface);
}
.carousel-kicker {
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
}
.carousel-slide.red .carousel-kicker,
.carousel-slide.peach .carousel-kicker {
  color: var(--accent-soft);
}
.carousel-title {
  font-family: var(--font-heading);
  font-size: var(--text-xl);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.16;
  margin: 0;
  text-wrap: balance;
}
@media (min-width: 768px) {
  .carousel-title {
    font-size: var(--text-2xl);
  }
}
.carousel-sub {
  font-size: var(--text-sm);
  line-height: 1.5;
  margin: 0;
  opacity: 0.95;
  max-width: 260px;
}
.carousel-slide.red .carousel-sub,
.carousel-slide.peach .carousel-sub {
  opacity: 0.9;
}
.carousel-cta {
  margin-top: var(--space-3);
  width: fit-content;
  align-self: start;
}
.carousel-art {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: var(--promo-art-width);
  min-width: var(--promo-art-min-width);
  height: var(--promo-art-height);
  margin-right: var(--promo-art-margin-right);
  z-index: 1;
  position: relative;
}
.carousel-art img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 8px 14px rgba(23, 20, 13, 0.18));
  -webkit-user-drag: none;
  pointer-events: none;
}
@media (max-width: 767px) {
  .carousel-art {
    width: var(--promo-mobile-art-width);
    min-width: var(--promo-mobile-art-min-width);
    height: var(--promo-mobile-art-height);
    margin-right: var(--promo-mobile-art-margin-right);
  }
  .carousel-sub {
    font-size: var(--text-xs);
    max-width: 220px;
  }
  .carousel-cta {
    height: var(--promo-mobile-btn-height);
    padding-inline: var(--promo-mobile-btn-padding-inline);
    font-size: var(--text-xs);
  }
}

/* Navigation arrows */
.carousel-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: var(--control-height-lg);
  height: var(--control-height-lg);
  border-radius: 50%;
  border: 1px solid var(--border-hairline);
  background: var(--bg-surface);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 3;
  transition: opacity var(--motion-fast) var(--ease-out), background-color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out);
  opacity: 0.65;
  pointer-events: auto;
}
.carousel-wrap:hover .carousel-nav {
  opacity: 1;
}
.carousel-prev { left: var(--space-2); }
.carousel-next { right: var(--space-2); }
.carousel-nav:hover {
  background: var(--primary);
  color: var(--bg-surface);
  border-color: var(--primary);
  transform: translateY(-50%) translateX(-2px);
}
.carousel-next:hover {
  transform: translateY(-50%) translateX(2px);
}
@media (max-width: 767px) {
  .carousel-nav {
  width: var(--control-height-lg);
  height: var(--control-height-lg);
  }
}

/* Dots */
.carousel-dots {
  display: flex;
  justify-content: center;
  gap: var(--space-1);
  margin-top: var(--space-1-5);
}
.carousel-dot {
  width: var(--space-2);
  height: var(--space-0-5);
  border-radius: var(--radius-pill);
  border: none;
  background: var(--border-hairline);
  cursor: pointer;
  transition: width var(--motion-fast) var(--ease-out), background-color var(--motion-fast) var(--ease-out);
}
.carousel-dot.active {
  width: var(--space-4-5);
  background: var(--primary);
}
@media (prefers-reduced-motion: reduce) {
  .carousel-slide,
  .carousel-nav,
  .carousel-dot {
    transition: none;
    animation: none;
  }
  .carousel-wrap {
    animation: none;
  }
}
 .carousel-art :deep(.commerce223-combo-art), .carousel-art :deep(img) { width: 100%; height: 100%; object-fit: contain; }
</style>