<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { Truck, Clock3 } from '@lucide/vue';
import { useStorefrontSwitch } from '../composables/useStorefrontSwitch';

const { canSwitch, design, switchBlock, switchLinks } = useStorefrontSwitch();
const v1 = design === 'v1';
</script>
<template>
  <div class="top-strip" :class="{ 'v1-awning-top-strip': v1 }">
    <div class="top-strip-inner">
      <div class="top-strip-main">
        <span id="top-strip-hours" class="top-strip-hours-chip">
          <span v-if="v1" class="v1-live-dot" aria-hidden="true"></span>
          <Clock3 :size="13" aria-hidden="true" /> 8:30 – 17:30
        </span>
        <span class="top-strip-sep" aria-hidden="true">·</span>
        <span class="top-strip-icon">
          <Truck :size="14" aria-hidden="true" />
          {{ v1 ? 'Giao tận bàn văn phòng · Miễn phí nội bộ' : 'Mua sắm tiện lợi · Giao tận văn phòng' }}
        </span>
        <template v-if="!v1">
          <span class="top-strip-sep" aria-hidden="true">·</span>
          <RouterLink to="/deals">Khám phá ưu đãi</RouterLink>
        </template>
      </div>
      <div v-if="v1 && canSwitch" class="top-strip-switch" aria-label="Chuyển giao diện">
        <span class="top-strip-switch-current" aria-current="true">{{ design.toUpperCase() }}</span>
        <template v-if="!switchBlock">
          <a
            v-for="link in switchLinks"
            :key="link.name"
            class="top-strip-switch-link"
            :href="link.href"
          >{{ link.name.toUpperCase() }}</a>
        </template>
        <span v-else class="top-strip-switch-blocked" :title="switchBlock">{{ switchBlock }}</span>
      </div>
    </div>
  </div>
</template>
