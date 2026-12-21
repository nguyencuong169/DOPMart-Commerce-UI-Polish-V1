<script setup lang="ts">
import type { StageOrnament } from './stageOrnament';

defineProps<{ motif: StageOrnament }>();
</script>

<template>
  <span class="v3-pack-ornament" :data-motif="motif" aria-hidden="true">
    <svg v-if="motif!=='sky'" viewBox="0 0 160 160" fill="none" focusable="false" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <g v-if="motif==='corn'">
        <path d="M81 43c-14-5-32 5-33 23-1 12 6 27 20 29 18 3 31-13 32-31 0-10-9-18-19-21Z"/>
        <path d="M123 34c-9-2-16 5-16 15 1 11 7 19 16 18 11-2 17-16 13-24-2-5-8-8-13-9Z"/>
        <path d="M114 87c-11 1-19 11-16 26 2 11 12 18 22 13 13-6 18-23 11-32-4-5-11-8-17-7Z"/>
        <path d="M64 54c-6 3-10 10-9 17M111 102c-5 5-6 10-4 15" opacity=".6"/>
      </g>
      <g v-else-if="motif==='crisp'">
        <path d="M39 78c14-24 44-35 77-39 15-2 26 8 20 24-11 29-42 63-68 61-20-2-43-21-29-46Z"/>
        <path d="M45 105c27-5 55-24 80-48M53 114c24-5 47-21 64-41M54 87c25-7 43-18 62-35" opacity=".66"/>
        <path d="M96 30c9-6 24-10 35-8" opacity=".55"/>
      </g>
      <g v-else-if="motif==='gummy'">
        <path d="M68 49a10 10 0 0 1 17-9 24 24 0 0 1 24 2 10 10 0 1 1 13 14c5 8 4 15-1 21 13 1 19 17 10 20-4 1-8-1-13-5 0 8-1 16-7 20 1 10-14 16-17 4h-6c-5 9-18 5-16-5-8-6-10-13-8-21-7 2-14 2-15-4-1-5 4-10 16-13-3-6-3-13 3-24Z"/>
        <circle cx="49" cy="59" r="4" opacity=".55"/>
        <circle cx="137" cy="119" r="4" opacity=".55"/>
      </g>
      <g v-else-if="motif==='leaf'">
        <path d="M46 116c14-28 37-48 70-69M68 97C53 69 71 51 119 41c4 35-13 65-51 56Z"/>
        <path d="M85 81l-3-12m13 4 14 2" opacity=".66"/>
      </g>
      <g v-else-if="motif==='bubbles'">
        <circle cx="106" cy="69" r="27"/>
        <circle cx="62" cy="99" r="14"/>
        <circle cx="128" cy="116" r="9" opacity=".65"/>
        <path d="M94 60a15 15 0 0 1 12-6" opacity=".65"/>
      </g>
      <g v-else>
        <path d="M50 109a56 56 0 0 1 79-63M63 116a43 43 0 0 1 61-49M78 120a29 29 0 0 1 42-32"/>
      </g>
    </svg>
  </span>
</template>
