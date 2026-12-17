<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ held: boolean; productName: string }>()
const id = useId()
const silhouette = 'M16 38C20 21 39 14 62 23C70 6 101 0 120 12C128 16 133 21 136 25C153 16 178 24 181 39C195 42 198 53 196 63C194 76 177 87 160 79C149 86 138 86 126 81C119 86 110 85 107 83C105 91 100 96 97 98C97 89 93 84 85 80C75 86 64 86 53 81C40 85 30 83 22 78C9 78 2 68 3 57C4 48 9 41 16 38Z'
</script>

<template>
  <span class="stock-cloud" role="status">
    <svg viewBox="0 0 200 101" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient :id="id + '-glass'" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0" stop-color="white" stop-opacity=".29"/>
          <stop offset=".29" stop-color="white" stop-opacity=".08"/>
          <stop offset=".51" stop-color="midnightblue" stop-opacity=".12"/>
          <stop offset=".73" stop-color="midnightblue" stop-opacity=".10"/>
          <stop offset=".94" stop-color="white" stop-opacity=".11"/>
          <stop offset="1" stop-color="white" stop-opacity=".18"/>
        </linearGradient>
        <linearGradient :id="id + '-rim'" x1=".16" x2=".69" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0" stop-color="white"/>
          <stop offset=".30" stop-color="#e2e9f3"/>
          <stop offset=".50" stop-color="#a8c5ee"/>
          <stop offset=".71" stop-color="#5186d4"/>
          <stop offset=".91" stop-color="#0745aa"/>
          <stop offset="1" stop-color="#083580"/>
        </linearGradient>
        <linearGradient :id="id + '-rim-reflection'" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset=".38" stop-color="#265dad" stop-opacity="0"/>
          <stop offset="1" stop-color="#a8c5ee" stop-opacity=".82"/>
        </linearGradient>
        <radialGradient :id="id + '-sheen'">
          <stop offset="0" stop-color="white" stop-opacity=".88"/>
          <stop offset=".48" stop-color="white" stop-opacity=".61"/>
          <stop offset="1" stop-color="white" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path :d="silhouette" fill="none" stroke="black" stroke-opacity=".27" stroke-width="3" transform="translate(0 1.3)"/>
      <path :d="silhouette" fill="none" :stroke="'url(#' + id + '-rim-reflection)'" stroke-width="3" stroke-linejoin="round" transform="translate(0 .65)"/>
      <path :d="silhouette" :fill="'url(#' + id + '-glass)'" :stroke="'url(#' + id + '-rim)'" stroke-width="2.1" stroke-linejoin="round"/>
      <g :fill="'url(#' + id + '-sheen)'">
        <ellipse cx="45" cy="30" rx="17" ry="5.7" transform="rotate(-29 45 30)"/>
        <ellipse cx="93" cy="18" rx="26" ry="7.3" transform="rotate(-22 93 18)"/>
        <ellipse cx="155" cy="29" rx="14" ry="4.8" transform="rotate(14 155 29)"/>
      </g>
    </svg>
    <span class="status-copy">
      <span class="sr-only">{{ productName }}: </span>
      <span class="status-heading" aria-hidden="true">Sản phẩm</span>
      <span>{{ held ? 'đang bị giữ chỗ' : 'tạm hết hàng' }}</span>
    </span>
  </span>
</template>

<style scoped>
.stock-cloud.stock-cloud{
 position:absolute;z-index:2;left:var(--cloud-x,50%);bottom:calc(100% - var(--cloud-y,16%) + 4px);
 /* Grow continuously with the viewport, but never outrun the tile. */
 --cloud-ideal:clamp(7.75rem,calc(6.75rem + 7.5vw),13.5rem);
 translate:-50% 0;width:min(var(--cloud-ideal),173%,calc(100cqi - 24px));
 aspect-ratio:244/101;
 height:auto;display:grid;place-items:center;pointer-events:none;isolation:isolate;container-type:inline-size;
 color:white;filter:drop-shadow(0 3px 3px color-mix(in srgb,black 23%,transparent));
}
.stock-cloud svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.stock-cloud .status-copy{
 position:relative;height:auto;display:grid;justify-items:center;margin-top:-2.8%;
 font-size:clamp(.75rem,8.55cqi,1.125rem);font-weight:400;line-height:1.14;
 letter-spacing:-.009em;white-space:nowrap;color:white;
 /* Tight edge contrast; keep the surrounding glass clear and the font regular. */
 -webkit-text-stroke:.16px currentColor;
 --copy-edge:0 -1px 1px #14223b,-1px 0 1px #14223b,1px 0 1px #14223b,0 1px 1px #14223b;
 text-shadow:var(--copy-edge),0 1px 2px #14223b;
}
.status-copy > span:not(.sr-only){position:static;height:auto;display:block}
.status-copy > .status-heading:not(.sr-only){display:inline-flex;align-items:center;gap:.42em}
.status-heading::before{
 content:"";display:block;inline-size:.42em;block-size:.42em;flex:none;border-radius:50%;
 background:#ffae54;box-shadow:0 0 0 1px #5b321a;
}
.status-copy .sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(prefers-reduced-motion:no-preference){
 .status-copy{animation:cloud-copy-breathe .85s ease-in-out 2}
 @keyframes cloud-copy-breathe{0%,100%{text-shadow:var(--copy-edge),0 1px 2px #14223b}50%{text-shadow:var(--copy-edge),0 1px 2px #14223b,0 0 5px #dbe7ff}}
}
</style>
