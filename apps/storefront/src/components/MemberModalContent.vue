<script setup lang="ts">
import { Gift } from '@lucide/vue';
import type { UserProfile } from '../types';
import DopAsyncButton from './common/DopAsyncButton.vue';

const props = defineProps<{ profile: UserProfile }>();
const emit = defineEmits<{ close: []; gotoDeals: [] }>();
</script>
<template>
<div class="member-modal">
  <div class="member-modal-badge" aria-hidden="true">
    <Gift :size="40" />
  </div>
  <div class="member-modal-tier">
    Hạng {{ props.profile.tier }} • {{ props.profile.points }} điểm
  </div>
  <p class="member-modal-desc">Tích lũy thêm 80 điểm để nâng hạng Vàng và nhận Freeship mọi đơn hàng!</p>
  <DopAsyncButton
    variant="primary"
    icon="arrow"
    lock-width
    class="btn-pill-primary member-modal-cta"
    label="Khám phá ưu đãi ngay"
    @click="emit('close'); emit('gotoDeals')"
  />
</div>
</template>

<style scoped>
.member-modal {
  text-align: center;
  padding: var(--space-2) 0 var(--space-4);
}
.member-modal-badge {
  width: 68px;
  height: 68px;
  margin: 0 auto;
  border-radius: var(--radius-pill);
  display: grid;
  place-items: center;
  background: var(--cta-secondary-hover);
  color: var(--cta-primary-bg);
}
.member-modal-tier {
  font-size: 18px;
  font-weight: var(--font-bold);
  margin-top: var(--space-2);
  color: var(--text-primary);
}
.member-modal-desc {
  font-size: var(--text-label);
  color: var(--text-muted);
  margin: var(--space-1) 0 var(--space-4);
}
.member-modal-cta {
  width: 100%;
  min-height: var(--btn-height-md);
}
</style>
