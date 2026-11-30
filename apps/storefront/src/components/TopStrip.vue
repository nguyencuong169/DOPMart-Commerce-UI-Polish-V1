<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { switchView } = actions;
</script>
<template>
<div class="top-strip">
<div class="top-strip-inner">
<span class="top-strip-icon">
<svg fill="none" height="14" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" width="14">
<rect height="13" rx="2" width="15" x="1" y="3"></rect>
<polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
<circle cx="5.5" cy="18.5" r="2.5"></circle>
<circle cx="18.5" cy="18.5" r="2.5"></circle>
</svg>
        Freeship cho đơn từ 199.000đ
      </span>
<span class="top-strip-sep">|</span>
<a href="#deals" @click.prevent="switchView('deals')">
        🎁 Ưu đãi mới mỗi tuần
      </a>
<span class="top-strip-sep">|</span>
<span id="top-strip-hours">⚡ Mở cửa 8:30 – 17:30 • Giao nhanh 2 giờ tại Hà Nội</span>
</div>
</div>
</template>