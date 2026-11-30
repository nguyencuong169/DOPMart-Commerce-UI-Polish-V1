<script setup lang="ts">
import type { UserProfile } from '../types';
const props = defineProps<{ profile: UserProfile }>();
const emit = defineEmits<{ close: []; gotoDeals: [] }>();
</script>
<template>
<div class="member-modal" style="text-align: center; padding: 8px 0 14px;">
  <svg width="64" height="64" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="14" y="28" width="44" height="34" rx="6" fill="#FF5B57"/>
    <rect x="11" y="20" width="50" height="10" rx="4" fill="#FF7571"/>
    <rect x="32" y="20" width="8" height="42" fill="#FFC531"/>
    <path d="M36 20 C26 10 18 14 22 20 Z" fill="#FFC531"/>
    <path d="M36 20 C46 10 54 14 50 20 Z" fill="#FFC531"/>
  </svg>
  <div style="font-size: 18px; font-weight: 800; margin-top: 8px;">
    Hạng {{ props.profile.tier }} • {{ props.profile.points }} điểm
  </div>
  <p style="font-size: 13px; color: var(--text-muted); margin-top: 4px;">Tích lũy thêm 80 điểm để nâng hạng Vàng và nhận Freeship mọi đơn hàng!</p>
  <button class="btn-pill-primary" style="width: 100%;" type="button" @click="emit('close'); emit('gotoDeals')">Khám phá ưu đãi ngay →</button>
</div>
</template>
