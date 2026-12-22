<script setup lang="ts">
import { computed } from 'vue';
import { sellerSections, sellerStatus } from '../../composables/useSellerConsole';

type Section = (typeof sellerSections)[number]['id'];
const props = defineProps<{
  name?: string;
  logo?: string;
  status?: string;
  paused?: boolean;
  canOperate: boolean;
  canSeeOrders: boolean;
  saving: boolean;
  active: Section;
  pending: number;
  inDrawer?: boolean;
}>();
const emit = defineEmits<{ navigate: [section: Section] }>();
const sections = computed(() => sellerSections.filter(item => props.canOperate || ['profile','orders','statistics'].includes(item.id)));
const label = computed(() => props.status === 'ACTIVE' && props.paused ? 'Tạm ngưng nhận đơn' : sellerStatus[props.status ?? ''] || 'Chưa xác định');
</script>

<template>
  <header class="seller-workspace-chrome">
    <div v-if="name" class="seller-mast">
      <div class="seller-mast-identity">
        <img v-if="logo" :src="logo" alt="" width="38" height="38" />
        <span v-else class="seller-mast-placeholder" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M4 11v9h16v-9M3 11l2-6h14l2 6M3 11c0 3 4 3 4 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 4 3 4 0M10 20v-5h4v5"/></svg>
        </span>
        <div>
          <p v-if="!inDrawer">Gian hàng của tôi</p>
          <component :is="inDrawer ? 'h2' : 'h1'">{{ name }}</component>
        </div>
      </div>
      <span class="seller-mast-status" :data-active="status === 'ACTIVE' && !paused">
        <span aria-hidden="true" />{{ label }}
      </span>
    </div>
    <h1 v-else class="seller-mast">Gian hàng của tôi</h1>
    <nav v-if="canSeeOrders" class="seller-workspace-tabs" aria-label="Quản lý gian hàng">
      <button v-for="section in sections" :key="section.id" type="button" :aria-label="section.label"
        :aria-pressed="active === section.id" :disabled="saving" @click="emit('navigate', section.id)">
        {{ section.compact }}<small v-if="section.id === 'orders' && pending" aria-hidden="true">{{ pending > 99 ? '99+' : pending }}</small>
      </button>
    </nav>
  </header>
</template>
