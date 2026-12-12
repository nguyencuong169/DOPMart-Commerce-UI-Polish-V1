<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import type { Flavor } from '@/data/products'

/**
 * High-craft procedural SVG soda can matching the Pepsi rebrand reference:
 * - Full-bleed painted curved shoulder & tapered base (no wide tin neck bands)
 * - Dark gunmetal / specular rolled lip & concave base rim
 * - All 8 flavor-specific rebrand graphics (swooping '6' ribbon, cherry stem,
 *   silver Diet mark, Cuba Libre star, etc.)
 * - GPU-composited CSS floor/cast shadows & rAF-throttled 3D tilt (zero lag).
 */
const props = withDefaults(
  defineProps<{
    flavor: Flavor
    /** `floor` = soft contact shadow, `cast` = directional left shadow, `none` = flat. */
    shadow?: 'floor' | 'cast' | 'none'
    condensation?: boolean
    /** Pointer-driven 3D tilt. */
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
    tilt: 8,
    alt: undefined,
  },
)

const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const id = (name: string): string => `can-${uid}-${name}`

/* Realistic 330ml sleek can silhouette (width 108 in 132 viewBox, height 198 in 216 viewBox -> ~1:1.83) */
const CAN_BODY =
  'M27 11 C25 19 12 27 12 42 L12 184 C12 197 20 205 30 208 L102 208 C112 205 120 197 120 184 L120 42 C120 27 107 19 105 11 Z'

/* Flavors using the swooping upper-right ribbon ('6'-loop from top shoulder) */
const isSwoop = computed(() =>
  props.flavor.id === 'zero-sugar' || props.flavor.id === 'lime' || props.flavor.id === 'crystal',
)
const hasCherryStem = computed(
  () => props.flavor.id === 'wild-cherry' || props.flavor.id === 'cherry-vanilla',
)
const isLightBody = computed(
  () => props.flavor.id === 'diet' || props.flavor.id === 'crystal' || props.flavor.id === 'cherry-vanilla',
)

/* Crisp deterministic studio water droplets (kept lean for 60fps rendering) */
interface Drop {
  x: number
  y: number
  r: number
}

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

const drops = computed<Drop[]>(() => {
  if (!props.condensation) return []
  const rand = mulberry32(hash(props.flavor.id))
  return Array.from({ length: 34 }, () => ({
    x: 17 + rand() * 98,
    y: 22 + rand() * 174,
    r: 0.85 + rand() * rand() * 2.6,
  }))
})

/* rAF-throttled GPU 3D tilt (never mutates SVG stops) */
const rx = ref(0)
const ry = ref(0)
const hovering = ref(false)
let rafId = 0

const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function onPointerMove(e: PointerEvent): void {
  if (!props.interactive || reduceMotion || e.pointerType === 'touch') return
  const el = e.currentTarget as HTMLElement
  const clientX = e.clientX
  const clientY = e.clientY
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const px = (clientX - rect.left) / rect.width - 0.5
    const py = (clientY - rect.top) / rect.height - 0.5
    ry.value = px * props.tilt * 1.6
    rx.value = -py * props.tilt
    hovering.value = true
  })
}

function onPointerLeave(): void {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  rx.value = 0
  ry.value = 0
  hovering.value = false
}

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})

const tiltStyle = computed(() =>
  props.interactive
    ? {
        transform: `perspective(1000px) rotateX(${rx.value.toFixed(2)}deg) rotateY(${ry.value.toFixed(2)}deg) translateZ(0)`,
        transition: hovering.value
          ? 'transform 110ms ease-out'
          : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
      }
    : undefined,
)
</script>

<template>
  <div
    class="can-visual relative select-none"
    :style="tiltStyle"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <!-- Pure CSS GPU-composited shadows (zero SVG blur filter overhead) -->
    <div
      v-if="shadow === 'cast'"
      aria-hidden="true"
      class="pointer-events-none absolute -left-[46%] bottom-[1.5%] right-[10%] h-[8.5%] rounded-full"
      style="background: radial-gradient(58% 55% at 72% 52%, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0) 100%)"
    />
    <div
      v-else-if="shadow === 'floor'"
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-[10%] bottom-[1%] h-[7%] rounded-full"
      style="background: radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 100%)"
    />

    <svg
      viewBox="0 0 132 216"
      class="relative z-10 block h-auto w-full"
      :role="alt ? 'img' : undefined"
      :aria-label="alt"
      :aria-hidden="alt ? undefined : 'true'"
    >
      <defs>
        <clipPath :id="id('body')">
          <path :d="CAN_BODY" />
        </clipPath>

        <!-- Base metallic paint gradient -->
        <linearGradient :id="id('paint')" x1="12" x2="120" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" :stop-color="flavor.can.metal[0]" />
          <stop offset="0.22" :stop-color="flavor.can.metal[1]" />
          <stop offset="0.54" :stop-color="flavor.can.metal[1]" />
          <stop offset="0.72" :stop-color="flavor.can.metal[2]" />
          <stop offset="0.9" :stop-color="flavor.can.metal[1]" />
          <stop offset="1" :stop-color="flavor.can.metal[0]" />
        </linearGradient>

        <!-- Studio cylinder lighting & specular sheen -->
        <linearGradient :id="id('cyl')" x1="12" x2="120" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#000" :stop-opacity="isLightBody ? 0.42 : 0.62" />
          <stop offset="0.11" stop-color="#000" :stop-opacity="isLightBody ? 0.12 : 0.2" />
          <stop offset="0.24" stop-color="#fff" stop-opacity="0.16" />
          <stop offset="0.38" stop-color="#000" stop-opacity="0" />
          <stop offset="0.64" stop-color="#fff" stop-opacity="0.06" />
          <stop offset="0.74" stop-color="#fff" :stop-opacity="isLightBody ? 0.48 : 0.34" />
          <stop offset="0.82" stop-color="#fff" stop-opacity="0.05" />
          <stop offset="0.93" stop-color="#000" :stop-opacity="isLightBody ? 0.32 : 0.48" />
          <stop offset="1" stop-color="#000" stop-opacity="0.65" />
        </linearGradient>

        <!-- Shoulder & bottom curvature vertical shading -->
        <linearGradient :id="id('vert')" x1="0" x2="0" y1="9" y2="210" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#000" stop-opacity="0.45" />
          <stop offset="0.07" stop-color="#fff" stop-opacity="0.22" />
          <stop offset="0.16" stop-color="#000" stop-opacity="0" />
          <stop offset="0.88" stop-color="#000" stop-opacity="0" />
          <stop offset="0.96" stop-color="#000" stop-opacity="0.45" />
          <stop offset="1" stop-color="#000" stop-opacity="0.78" />
        </linearGradient>

        <!-- Dark chrome rolled top rim -->
        <linearGradient :id="id('rim')" x1="24" x2="108" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#0D1015" />
          <stop offset="0.2" stop-color="#8A929E" />
          <stop offset="0.34" stop-color="#14181F" />
          <stop offset="0.66" stop-color="#1E232B" />
          <stop offset="0.78" stop-color="#E6ECF2" />
          <stop offset="0.9" stop-color="#353B45" />
          <stop offset="1" stop-color="#0D1015" />
        </linearGradient>
      </defs>

      <!-- ==================== CLIPPED PAINTED CAN BODY ==================== -->
      <g :clip-path="`url(#${id('body')})`">
        <!-- Base painted aluminum -->
        <rect x="10" y="9" width="112" height="202" :fill="`url(#${id('paint')})`" />

        <!-- Cuba Libre split midnight-navy / obsidian-black body -->
        <rect v-if="flavor.id === 'cuba-libre'" x="66" y="9" width="56" height="202" fill="#07080B" opacity="0.88" />

        <!-- ===== VARIANT A: SWOOPING '6'-RIBBON (Zero Sugar, Lime, Crystal) ===== -->
        <template v-if="isSwoop">
          <!-- Upper-right crimson shoulder wave -->
          <path
            d="M44 9 H122 V102 C100 104 72 86 53 56 C45 42 43 24 44 9 Z"
            :fill="flavor.can.topBand ?? '#D9232E'"
          />
          <!-- Core flavor circle nestled inside the ribbon loop -->
          <circle cx="67" cy="91" r="24" :fill="flavor.can.disc" />
          <!-- White swooping '6' stem meeting the exact left tangent (43, 91) of the ring -->
          <path
            d="M44 9 C42.5 38 42.5 66 43 91"
            fill="none"
            :stroke="flavor.can.ring"
            stroke-width="8.2"
            stroke-linecap="round"
          />
          <circle
            cx="67"
            cy="91"
            r="24"
            fill="none"
            :stroke="flavor.can.ring"
            stroke-width="8.2"
          />
          <!-- White shoulder-wave ribbon tail sweeping smoothly to right edge -->
          <path
            d="M84 74 C96 86 108 100 122 100"
            fill="none"
            :stroke="flavor.can.ring"
            stroke-width="8"
            stroke-linecap="round"
          />
        </template>

        <!-- ===== VARIANT B: CLASSIC / DIET / CHERRY / CUBA DISC & OFFSET RINGS ===== -->
        <template v-else>
          <!-- Cherry stem arc sweeping up to the right shoulder (Wild Cherry & Cherry Vanilla) -->
          <path
            v-if="hasCherryStem"
            d="M68 88 C74 58 92 40 118 35"
            fill="none"
            :stroke="flavor.can.ring"
            stroke-width="2.6"
            stroke-linecap="round"
          />

          <!-- Main core disc -->
          <circle cx="68" cy="100" r="27.5" :fill="flavor.can.disc" />

          <!-- Cuba Libre center white 5-point star -->
          <polygon
            v-if="flavor.id === 'cuba-libre'"
            points="68,91 70.4,97.2 77,97.5 71.8,101.6 73.6,108 68,104.3 62.4,108 64.2,101.6 59,97.5 65.6,97.2"
            fill="#E8EEF5"
          />

          <!-- Offset framing ring -->
          <circle
            cx="68.5"
            cy="99.5"
            r="31.5"
            fill="none"
            :stroke="flavor.can.ring"
            stroke-width="3.6"
          />

          <!-- Lower-left small ring -->
          <circle
            cx="45"
            cy="121.5"
            r="11.5"
            :fill="flavor.can.ringFill ?? 'none'"
            :stroke="flavor.can.ring"
            stroke-width="3.4"
          />
        </template>

        <!-- Small ® mark -->
        <g transform="translate(99 72)" opacity="0.72">
          <circle r="3.4" fill="none" :stroke="isLightBody ? '#222' : '#FFF'" stroke-width="0.7" />
          <text
            y="1.3"
            text-anchor="middle"
            font-family="Inter, system-ui, sans-serif"
            font-size="4.2"
            font-weight="700"
            :fill="isLightBody ? '#222' : '#FFF'"
          >
            R
          </text>
        </g>

        <!-- ===== FLAVOR TYPOGRAPHY ===== -->
        <!-- Zero Sugar: bold squared red MAX + stacked ZERO / SUGAR -->
        <template v-if="flavor.id === 'zero-sugar'">
          <text
            x="66"
            y="151"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="14.5"
            letter-spacing="1.2"
            fill="#D9232E"
          >
            MAX
          </text>
          <text
            x="66"
            y="165"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="6.4"
            letter-spacing="1.6"
            fill="#E5E7EB"
          >
            ZERO
          </text>
          <text
            x="66"
            y="173.5"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="6.4"
            letter-spacing="1.6"
            fill="#E5E7EB"
          >
            SUGAR
          </text>
        </template>

        <!-- Diet Pepsi: minimalist dark DIET wordmark -->
        <template v-else-if="flavor.id === 'diet'">
          <text
            x="68"
            y="163"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="9.5"
            letter-spacing="1.8"
            fill="#141619"
          >
            DIET
          </text>
        </template>

        <!-- Pepsi Classic: squared techno PEPSI + CLASSIC -->
        <template v-else-if="flavor.id === 'classic'">
          <text
            x="66"
            y="159"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="13.5"
            letter-spacing="1"
            fill="#FFFFFF"
          >
            PEPSI
          </text>
          <text
            x="66"
            y="171.5"
            text-anchor="middle"
            font-family="Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="5.6"
            letter-spacing="2"
            fill="#D6E6FF"
          >
            CLASSIC
          </text>
        </template>

        <!-- Lime: green LIME + stacked NATURAL / FLAVOR -->
        <template v-else-if="flavor.id === 'lime'">
          <text
            x="66"
            y="149"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="12.5"
            letter-spacing="1.2"
            fill="#84CC16"
          >
            LIME
          </text>
          <text
            x="66"
            y="161"
            text-anchor="middle"
            font-family="Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="4.8"
            letter-spacing="1.6"
            fill="#CBD5E1"
          >
            NATURAL
          </text>
          <text
            x="66"
            y="168"
            text-anchor="middle"
            font-family="Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="4.8"
            letter-spacing="1.6"
            fill="#CBD5E1"
          >
            FLAVOR
          </text>
        </template>

        <!-- Crystal: crisp blue CRYSTAL -->
        <template v-else-if="flavor.id === 'crystal'">
          <text
            x="66"
            y="156"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="9.2"
            letter-spacing="1.3"
            fill="#0A4D9C"
          >
            CRYSTAL
          </text>
        </template>

        <!-- Wild Cherry / Cherry Vanilla / Cuba Libre: compact 2-line futuristic stack -->
        <template v-else>
          <text
            x="66"
            y="157"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="800"
            font-size="7.4"
            letter-spacing="1.5"
            :fill="flavor.can.labelColor"
          >
            {{ flavor.can.label }}
          </text>
          <text
            x="66"
            y="166.5"
            text-anchor="middle"
            font-family="Orbitron, Montserrat, system-ui, sans-serif"
            font-weight="700"
            font-size="6.4"
            letter-spacing="1.4"
            :fill="flavor.can.sublabelColor"
          >
            {{ flavor.can.sublabel }}
          </text>
        </template>

        <!-- Subtle shoulder neck crease highlight -->
        <path
          d="M13 38 Q66 41 119 38"
          fill="none"
          stroke="#FFFFFF"
          :stroke-opacity="isLightBody ? 0.35 : 0.14"
          stroke-width="1"
        />

        <!-- Cylinder 3D shading + vertical shoulder/base falloff -->
        <rect x="10" y="9" width="112" height="202" :fill="`url(#${id('cyl')})`" />
        <rect x="10" y="9" width="112" height="202" :fill="`url(#${id('vert')})`" />

        <!-- Studio condensation droplets -->
        <g v-if="condensation">
          <g v-for="(d, i) in drops" :key="i">
            <ellipse :cx="d.x + 0.35" :cy="d.y + d.r * 0.45" :rx="d.r * 0.9" :ry="d.r * 1.15" fill="#000" opacity="0.34" />
            <ellipse :cx="d.x" :cy="d.y" :rx="d.r * 0.85" :ry="d.r * 1.08" fill="#fff" :opacity="isLightBody ? 0.28 : 0.16" />
            <circle :cx="d.x - d.r * 0.3" :cy="d.y - d.r * 0.38" :r="d.r * 0.32" fill="#fff" opacity="0.88" />
          </g>
        </g>
      </g>

      <!-- ==================== DARK CHROME ROLLED TOP LIP & BASE RIM ==================== -->
      <!-- Concave dark base rim -->
      <path
        d="M28 206.5 Q66 211 104 206.5 L100 210 Q66 213.5 32 210 Z"
        fill="#080A0E"
        opacity="0.88"
      />

      <!-- Top rolled metallic rim -->
      <ellipse cx="66" cy="11" rx="40" ry="3.6" :fill="`url(#${id('rim')})`" />
      <ellipse cx="66" cy="10.4" rx="38.2" ry="2.4" fill="none" stroke="#E2E8F0" stroke-opacity="0.45" stroke-width="0.7" />
      <ellipse cx="66" cy="11.2" rx="34" ry="1.6" fill="#0B0E13" opacity="0.75" />
    </svg>
  </div>
</template>
