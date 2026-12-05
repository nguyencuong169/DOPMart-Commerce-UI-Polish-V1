<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { Truck, Clock3 } from '@lucide/vue';
</script>
<template>
  <div class="top-strip"><div class="top-strip-inner">
    <span class="top-strip-icon"><Truck :size="14" aria-hidden="true"/> Mua sắm tiện lợi · Giao tận văn phòng</span>
    <span class="top-strip-sep" aria-hidden="true">·</span><RouterLink to="/deals">Khám phá ưu đãi</RouterLink>
    <span class="top-strip-sep" aria-hidden="true">·</span><span id="top-strip-hours"><Clock3 :size="13" aria-hidden="true"/> 8:30 – 17:30</span>
  </div></div>
</template>
