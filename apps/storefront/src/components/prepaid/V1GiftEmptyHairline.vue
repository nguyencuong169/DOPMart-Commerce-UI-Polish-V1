<script setup lang="ts">
import { ref } from 'vue';

withDefaults(
  defineProps<{
    title: string;
    description: string;
    actionLabel?: string;
    variant?: 'cards' | 'requests' | 'signed-out';
  }>(),
  {
    actionLabel: undefined,
    variant: 'cards',
  },
);

const emit = defineEmits<{
  (e: 'action'): void;
}>();

const stageEl = ref<HTMLElement | null>(null);
const offsetX = ref(0);
const offsetY = ref(0);

function handlePointerMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !stageEl.value) return;
  const rect = stageEl.value.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
  const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  offsetX.value = Number((nx * 6).toFixed(2));
  offsetY.value = Number((ny * 5).toFixed(2));
}

function handlePointerLeave() {
  offsetX.value = 0;
  offsetY.value = 0;
}
</script>

<template>
  <div
    ref="stageEl"
    class="v1-gift-hairline-empty"
    :data-variant="variant"
    :style="{ '--hx': `${offsetX}px`, '--hy': `${offsetY}px` }"
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
  >
    <div class="v1-gift-hairline-art" aria-hidden="true">
      <svg
        class="v1-gift-hairline-svg"
        viewBox="0 0 220 148"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        focusable="false"
      >
        <!-- Isometric subtle ground grid -->
        <g class="hl-grid" stroke="currentColor" stroke-width="0.9" stroke-linecap="round">
          <path d="M110 132 L26 92 L110 52 L194 92 Z" stroke-dasharray="3 4" />
          <path d="M68 112 L152 72" stroke-dasharray="2 4" />
          <path d="M68 72 L152 112" stroke-dasharray="2 4" />
        </g>

        <!-- Base isometric gift tray / envelope -->
        <g class="hl-base" stroke-linecap="round" stroke-linejoin="round">
          <path class="hl-fill-surface" d="M54 88 L110 62 L166 88 L110 114 Z" />
          <path class="hl-fill-subtle" d="M54 88 L110 114 L110 124 L54 98 Z" />
          <path class="hl-fill-subtle" d="M166 88 L110 114 L110 124 L166 98 Z" />
          <path class="hl-stroke-muted" d="M54 88 L110 62 L166 88 L110 114 Z" stroke-width="1.2" />
          <path class="hl-stroke-muted" d="M54 88 L54 98 L110 124 L166 98 L166 88" stroke-width="1.2" />
          <path class="hl-stroke-muted" d="M110 114 L110 124" stroke-width="1.2" />
        </g>

        <!-- Floating isometric DOP Gift card (interactive layer) -->
        <g class="hl-card-layer" stroke-linecap="round" stroke-linejoin="round">
          <path class="hl-card-fill" d="M66 64 L116 40 L164 62 L114 86 Z" />
          <path class="hl-card-edge" d="M66 64 L114 86 L114 91 L66 69 Z" />
          <path class="hl-card-edge" d="M164 62 L114 86 L114 91 L164 67 Z" />
          <path class="hl-stroke-primary" d="M66 64 L116 40 L164 62 L114 86 Z" stroke-width="1.35" />
          <path class="hl-stroke-primary" d="M66 64 L66 69 L114 91 L164 67 L164 62" stroke-width="1.2" />
          <!-- Ribbon hairline cross on card -->
          <path class="hl-stroke-accent" d="M91 52 L139 74" stroke-width="1.35" />
          <path class="hl-stroke-accent" d="M140 51 L90 75" stroke-width="1.35" />
          <!-- Bow loops -->
          <ellipse class="hl-stroke-accent" cx="111" cy="57" rx="6.5" ry="3.2" transform="rotate(-24 111 57)" stroke-width="1.2" />
          <ellipse class="hl-stroke-accent" cx="119" cy="57" rx="6.5" ry="3.2" transform="rotate(24 119 57)" stroke-width="1.2" />
          <!-- Minimal card chip & denomination lines -->
          <path class="hl-stroke-muted" d="M84 63 L93 59" stroke-width="1.15" />
          <path class="hl-stroke-muted" d="M126 73 L142 65" stroke-width="1.15" />
        </g>

        <!-- Fine geometric sparkles (secondary parallax layer) -->
        <g class="hl-sparks" stroke-linecap="round">
          <path class="hl-stroke-accent" d="M46 46 V54 M42 50 H50" stroke-width="1.25" />
          <path class="hl-stroke-gold" d="M178 38 V48 M173 43 H183" stroke-width="1.35" />
          <circle class="hl-stroke-muted" cx="164" cy="28" r="2.2" stroke-width="1.1" />
          <circle class="hl-stroke-accent" cx="62" cy="34" r="1.8" stroke-width="1.1" />
        </g>
      </svg>
    </div>

    <div class="v1-gift-hairline-copy">
      <strong class="v1-gift-hairline-title">{{ title }}</strong>
      <p class="v1-gift-hairline-desc">{{ description }}</p>
    </div>

    <button
      v-if="actionLabel"
      type="button"
      class="purchase-btn purchase-btn-outline v1-gift-hairline-action"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
    <slot name="action" />
  </div>
</template>

<style scoped>
.v1-gift-hairline-empty {
  --hx: 0px;
  --hy: 0px;
  display: grid;
  justify-items: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-6) var(--space-4);
  border: 1px dashed var(--border-default);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.v1-gift-hairline-art {
  inline-size: min(100%, 13.75rem);
  aspect-ratio: 220 / 148;
  display: grid;
  place-items: center;
}

.v1-gift-hairline-svg {
  inline-size: 100%;
  block-size: 100%;
  overflow: visible;
}

.hl-grid {
  color: var(--border-default);
  opacity: 0.9;
}

.hl-fill-surface {
  fill: var(--bg-surface);
}

.hl-fill-subtle {
  fill: color-mix(in srgb, var(--border-subtle) 55%, var(--bg-surface));
}

.hl-card-fill {
  fill: var(--bg-surface);
}

.hl-card-edge {
  fill: color-mix(in srgb, var(--cta-primary-bg) 14%, var(--bg-surface));
}

.hl-stroke-primary {
  stroke: var(--text-primary);
}

.hl-stroke-muted {
  stroke: var(--border-strong-field);
}

.hl-stroke-accent {
  stroke: var(--cta-primary-bg);
}

.hl-stroke-gold {
  stroke: var(--accent);
}

.hl-card-layer {
  transform: translate3d(var(--hx), calc(var(--hy) - 2px), 0);
  transition: transform var(--motion-normal) var(--ease-out);
}

.hl-sparks {
  transform: translate3d(calc(var(--hx) * -0.55), calc(var(--hy) * -0.55), 0);
  transition: transform var(--motion-slow) var(--ease-out);
}

.v1-gift-hairline-copy {
  display: grid;
  gap: var(--space-1);
  max-inline-size: 28rem;
}

.v1-gift-hairline-title {
  font-family: var(--font-heading);
  font-size: var(--text-base);
  font-weight: var(--font-bold);
  line-height: var(--leading-snug);
  color: var(--text-primary);
}

.v1-gift-hairline-desc {
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-normal);
  color: var(--text-muted);
}

.v1-gift-hairline-action {
  margin-block-start: var(--space-1);
  min-block-size: var(--btn-height-md);
}

@media (prefers-reduced-motion: reduce) {
  .hl-card-layer,
  .hl-sparks {
    transform: none;
    transition: none;
  }
}
</style>
