<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { Flavor } from '@/data/products'
import PepsiMarkShapes from '@/assets/brand/PepsiMarkShapes.vue'

/**
 * Procedural SVG can render: tapered aluminium neck + lid, cylinder shading,
 * rebrand mark (disc + rings), specular sheen that follows pointer tilt,
 * condensation droplets and either a soft floor shadow or the long cast
 * shadow used by the catalogue / detail references.
 *
 * Sizing is controlled by the parent (the SVG fills its container width).
 */
const props = withDefaults(
  defineProps<{
    flavor: Flavor
    /** `floor` = soft contact shadow, `cast` = long shadow to the left, `none` = flat. */
    shadow?: 'floor' | 'cast' | 'none'
    condensation?: boolean
    /** Pointer-driven 3D tilt with a moving highlight. */
    interactive?: boolean
    /** Max tilt in degrees for interactive mode. */
    tilt?: number
    /** Accessible label; decorative when omitted. */
    alt?: string
  }>(),
  {
    shadow: 'floor',
    condensation: true,
    interactive: false,
    tilt: 12,
    alt: undefined,
  },
)

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `can-${uid}-${name}`

const CAN_OUTLINE =
  'M16 12 C14 22 4 26 4 38 L4 198 C4 206 8 212 18 214 L102 214 C112 212 116 206 116 198 L116 38 C116 26 106 22 104 12 Z'

const viewHeight = computed(() => (props.shadow === 'floor' ? 226 : 218))

/* ----------------------------- Typography ----------------------------- */
const labelSize = computed(() => Math.min(24, 84 / (props.flavor.can.label.length * 0.68)))

/* ----------------------------- Condensation ----------------------------- */
interface Drop {
  x: number
  y: number
  r: number
}

/** Small deterministic PRNG so droplets are stable per flavor and SSR-safe. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

const drops = computed<{ big: Drop[]; mist: Drop[] }>(() => {
  if (!props.condensation) return { big: [], mist: [] }
  const rand = mulberry32(hash(props.flavor.id))
  const big: Drop[] = Array.from({ length: 46 }, () => ({
    x: 8 + rand() * 104,
    y: 20 + rand() * 186,
    r: 0.9 + rand() * rand() * 3.2,
  }))
  const mist: Drop[] = Array.from({ length: 110 }, () => ({
    x: 6 + rand() * 108,
    y: 16 + rand() * 194,
    r: 0.35 + rand() * 0.6,
  }))
  return { big, mist }
})

/* ----------------------------- Interactive tilt ----------------------------- */
const rx = ref(0)
const ry = ref(0)
const hovering = ref(false)
const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function onPointerMove(e: PointerEvent): void {
  if (!props.interactive || reduceMotion || e.pointerType === 'touch') return
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const px = (e.clientX - rect.left) / rect.width - 0.5
  const py = (e.clientY - rect.top) / rect.height - 0.5
  ry.value = px * props.tilt * 2
  rx.value = -py * props.tilt
  hovering.value = true
}

function onPointerLeave(): void {
  rx.value = 0
  ry.value = 0
  hovering.value = false
}

const tiltStyle = computed(() =>
  props.interactive
    ? {
        transform: `perspective(1100px) rotateX(${rx.value.toFixed(2)}deg) rotateY(${ry.value.toFixed(2)}deg)`,
        transition: hovering.value
          ? 'transform 120ms linear'
          : 'transform 700ms cubic-bezier(0.16, 1, 0.3, 1)',
      }
    : undefined,
)

/** Specular strip slides opposite the tilt, like light on a real cylinder. */
const specular = computed(() => {
  const shift = (-ry.value / Math.max(1, props.tilt * 2)) * 0.22
  const c = Math.min(0.62, Math.max(0.12, 0.28 + shift))
  return { a: c - 0.07, b: c, c: c + 0.05 }
})
</script>

<template>
  <div
    class="can-visual relative select-none [transform-style:preserve-3d]"
    :style="tiltStyle"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <svg
      :viewBox="`0 0 120 ${viewHeight}`"
      class="block h-auto w-full overflow-visible"
      :role="alt ? 'img' : undefined"
      :aria-label="alt"
      :aria-hidden="alt ? undefined : 'true'"
    >
      <defs>
        <clipPath :id="id('clip')">
          <path :d="CAN_OUTLINE" />
        </clipPath>

        <linearGradient :id="id('metal')" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" :stop-color="flavor.can.metal[0]" />
          <stop offset="0.16" :stop-color="flavor.can.metal[1]" />
          <stop offset="0.3" :stop-color="flavor.can.metal[2]" />
          <stop offset="0.46" :stop-color="flavor.can.metal[1]" />
          <stop offset="0.82" :stop-color="flavor.can.metal[0]" />
          <stop offset="1" :stop-color="flavor.can.metal[1]" />
        </linearGradient>

        <linearGradient :id="id('alu')" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#5A5F66" />
          <stop offset="0.18" stop-color="#C7CBD0" />
          <stop offset="0.3" stop-color="#FFFFFF" />
          <stop offset="0.48" stop-color="#AEB3B9" />
          <stop offset="0.8" stop-color="#5D6168" />
          <stop offset="1" stop-color="#8E939A" />
        </linearGradient>

        <radialGradient :id="id('lid')" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stop-color="#FFFFFF" />
          <stop offset="0.5" stop-color="#C4C9CE" />
          <stop offset="1" stop-color="#7C8188" />
        </radialGradient>

        <linearGradient :id="id('shade')" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#000" stop-opacity="0.6" />
          <stop offset="0.09" stop-color="#000" stop-opacity="0.22" />
          <stop :offset="specular.a" stop-color="#fff" stop-opacity="0" />
          <stop :offset="specular.b" stop-color="#fff" stop-opacity="0.42" />
          <stop :offset="specular.c" stop-color="#fff" stop-opacity="0.04" />
          <stop offset="0.66" stop-color="#000" stop-opacity="0" />
          <stop offset="0.9" stop-color="#000" stop-opacity="0.38" />
          <stop offset="0.95" stop-color="#fff" stop-opacity="0.1" />
          <stop offset="1" stop-color="#000" stop-opacity="0.55" />
        </linearGradient>

        <linearGradient :id="id('topfade')" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#000" stop-opacity="0.25" />
          <stop offset="0.12" stop-color="#000" stop-opacity="0" />
          <stop offset="0.9" stop-color="#000" stop-opacity="0" />
          <stop offset="1" stop-color="#000" stop-opacity="0.35" />
        </linearGradient>

        <filter :id="id('blur')" x="-30%" y="-200%" width="160%" height="500%">
          <feGaussianBlur stdDeviation="4" />
        </filter>

        <linearGradient :id="id('cast')" x1="110" x2="-95" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#000" stop-opacity="0.7" />
          <stop offset="0.55" stop-color="#000" stop-opacity="0.32" />
          <stop offset="1" stop-color="#000" stop-opacity="0" />
        </linearGradient>
      </defs>

      <!-- Shadows -->
      <ellipse
        v-if="shadow === 'floor'"
        cx="60"
        cy="215"
        rx="56"
        ry="6.5"
        fill="#000"
        opacity="0.6"
        :filter="`url(#${id('blur')})`"
      />
      <path
        v-else-if="shadow === 'cast'"
        d="M108 211 L-95 206 L-95 220 L108 218 Z"
        :fill="`url(#${id('cast')})`"
        :filter="`url(#${id('blur')})`"
      />

      <g :id="id('art')">
        <g :clip-path="`url(#${id('clip')})`">
          <!-- Painted body -->
          <rect x="0" y="0" width="120" height="220" :fill="`url(#${id('metal')})`" />

          <!-- Flavor band + rebrand mark -->
          <rect v-if="flavor.can.topBand" x="0" y="38" width="120" height="30" :fill="flavor.can.topBand" />
          <g transform="translate(62 112) scale(26)">
            <PepsiMarkShapes
              :disc="flavor.can.disc"
              :ring="flavor.can.ring"
              :ring-fill="flavor.can.ringFill"
              :stroke="0.11"
            />
          </g>

          <!-- Wordmark -->
          <text
            x="60"
            y="170"
            text-anchor="middle"
            font-family="Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-style="italic"
            :font-size="labelSize"
            letter-spacing="0.5"
            :fill="flavor.can.labelColor"
          >
            {{ flavor.can.label }}
          </text>
          <text
            x="60"
            y="183"
            text-anchor="middle"
            font-family="Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="6.6"
            letter-spacing="2.2"
            :fill="flavor.can.sublabelColor"
          >
            {{ flavor.can.sublabel }}
          </text>

          <!-- Unpainted aluminium neck & base -->
          <rect x="0" y="0" width="120" height="38" :fill="`url(#${id('alu')})`" />
          <rect x="0" y="37" width="120" height="1.4" fill="#000" opacity="0.25" />
          <rect x="0" y="200" width="120" height="20" :fill="`url(#${id('alu')})`" />
          <rect x="0" y="199" width="120" height="1.2" fill="#000" opacity="0.3" />

          <!-- Cylinder shading + specular sheen -->
          <rect x="0" y="0" width="120" height="220" :fill="`url(#${id('shade')})`" />
          <rect x="0" y="0" width="120" height="220" :fill="`url(#${id('topfade')})`" />

          <!-- Condensation -->
          <g v-if="condensation">
            <circle v-for="(d, i) in drops.mist" :key="`m${i}`" :cx="d.x" :cy="d.y" :r="d.r" fill="#fff" opacity="0.28" />
            <g v-for="(d, i) in drops.big" :key="`d${i}`">
              <ellipse :cx="d.x" :cy="d.y + d.r * 0.25" :rx="d.r" :ry="d.r * 1.2" fill="#000" opacity="0.22" />
              <ellipse :cx="d.x" :cy="d.y" :rx="d.r * 0.92" :ry="d.r * 1.1" fill="#fff" opacity="0.18" />
              <circle :cx="d.x - d.r * 0.35" :cy="d.y - d.r * 0.45" :r="d.r * 0.32" fill="#fff" opacity="0.85" />
            </g>
          </g>
        </g>

        <!-- Lid -->
        <ellipse cx="60" cy="12" rx="44" ry="6" :fill="`url(#${id('lid')})`" />
        <ellipse cx="60" cy="12.4" rx="37" ry="4.3" fill="#9BA1A7" stroke="#E9ECEF" stroke-width="0.8" />
        <rect x="56" y="9" width="20" height="5.6" rx="2.8" fill="#D3D7DB" stroke="#8D9298" stroke-width="0.5" />
        <circle cx="61" cy="11.8" r="1.1" fill="#7E838A" />
      </g>

    </svg>
  </div>
</template>
