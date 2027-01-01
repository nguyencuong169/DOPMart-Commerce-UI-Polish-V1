<script setup lang="ts">
import { computed } from 'vue'
import { v1BreakName } from '../../utils/prepaidCards'
const props=defineProps<{faceValue:number;stage?:boolean;compact?:boolean}>()
const words=computed(()=>v1BreakName(props.faceValue).toUpperCase().split(' '))
const star='M0 -32 Q3 -3 32 0 Q3 3 0 32 Q-3 3 -32 0 Q-3 -3 0 -32Z'
</script>
<template>
  <svg v-if="stage" class="prepaid-v1-break-backdrop" viewBox="0 0 1000 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <g fill="var(--break-bright)" opacity=".09" transform="rotate(-11 520 300)">
      <rect v-for="x in [605,722,839]" :key="x" :x="x" y="-200" width="95" height="1050" rx="47"/>
    </g>
    <g fill="var(--break-bright)" opacity=".13">
      <path :d="star" transform="translate(115 155) scale(2.6)"/>
      <path :d="star" transform="translate(865 365) scale(1.5)"/>
      <path :d="star" transform="translate(900 305) scale(.45)"/>
    </g>
    <circle cx="500" cy="268" r="237" fill="none" stroke="var(--break-deep)" stroke-width="1.5" opacity=".12"/>
  </svg>
  <svg v-else class="prepaid-v1-break-art" viewBox="0 0 480 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <g transform="rotate(-13 360 160)" fill="var(--break-ink)" opacity=".14">
      <rect v-for="x in [329,408,487]" :key="x" :x="x" y="-150" width="60" height="640" rx="30"/>
    </g>
    <g v-if="!compact" transform="rotate(-10 350 157)" class="prepaid-v1-break-type">
      <path d="M234 82 H480 V141 H234Z" fill="var(--break-tape)"/>
      <path d="M255 148 H480 V207 H255Z" fill="var(--break-accent)"/>
      <text x="247" y="125" :font-size="words[0].length>5?36:42" fill="var(--commerce-ink)">{{words[0]}}</text>
      <text x="268" y="191" font-size="42" fill="var(--break-accent-ink)">{{words[1]}}</text>
    </g>
    <path :d="star" transform="translate(419 59) scale(.65)" fill="var(--break-accent)"/>
    <path :d="star" transform="translate(448 239) scale(.9)" fill="var(--break-ink)"/>
    <path :d="star" transform="translate(407 258) scale(.29)" fill="var(--break-accent)"/>
    <g v-if="!compact" stroke="var(--break-ink)" opacity=".55" fill="none" stroke-width=".9"><path d="M285 242h85"/><path d="M285 248h54"/></g>
    <text v-if="!compact" x="286" y="264" font-size="9" fill="var(--break-ink)" font-weight="700" letter-spacing="1.7">GIỜ NGHỈ CÓ DOP</text>
  </svg>
</template>
