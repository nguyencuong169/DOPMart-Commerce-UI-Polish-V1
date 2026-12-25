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
  v1Polish?: boolean;
}>();
const emit = defineEmits<{ navigate: [section: Section]; rules: [] }>();
const sections = computed(() => sellerSections.filter(item => props.canOperate || ['profile','orders','statistics'].includes(item.id)));
const label = computed(() => props.status === 'ACTIVE' && props.paused ? 'Tạm ngưng nhận đơn' : sellerStatus[props.status ?? ''] || 'Chưa xác định');
function tabName(section: (typeof sellerSections)[number]) {
  if (!props.v1Polish) return section.label;
  const full = section.label.includes(section.compact) ? section.label : section.label + ' — ' + section.compact;
  return section.id === 'orders' && props.pending ? full + ' ' + (props.pending > 99 ? '99+' : props.pending) + ' chờ xác nhận' : full;
}
function revealTab(event: FocusEvent) {
  const button = event.currentTarget as HTMLElement;
  const rail = button.parentElement;
  if (props.v1Polish && rail && rail.scrollWidth > rail.clientWidth) button.scrollIntoView({block:'nearest',inline:'nearest'});
}
</script>

<template>
  <header class="seller-workspace-chrome">
    <div class="seller-mast">
      <div v-if="name" class="seller-mast-identity">
        <img v-if="logo" :src="logo" alt="" width="38" height="38" />
        <span v-else class="seller-mast-placeholder" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M4 11v9h16v-9M3 11l2-6h14l2 6M3 11c0 3 4 3 4 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 4 3 4 0M10 20v-5h4v5"/></svg>
        </span>
        <div>
          <p v-if="!inDrawer">Gian hàng của tôi</p>
          <component :is="inDrawer ? 'h2' : 'h1'">{{ name }}</component>
        </div>
      </div>
      <h1 v-else-if="!inDrawer" class="seller-mast-empty-title">Gian hàng của tôi</h1>
      <div class="seller-mast-actions">
        <span v-if="name" class="seller-mast-status" :data-active="status === 'ACTIVE' && !paused">
          <span aria-hidden="true" />{{ label }}
        </span>
        <button type="button" class="seller-rules-link seller-use-button" aria-haspopup="dialog" @click="emit('rules')">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>
          Nội quy gian hàng
        </button>
      </div>
    </div>
    <nav v-if="canSeeOrders" class="seller-workspace-tabs" aria-label="Quản lý gian hàng">
      <button v-for="section in sections" :key="section.id" type="button" :aria-label="tabName(section)" @focus="revealTab"
        :aria-pressed="active === section.id" :disabled="saving" @click="emit('navigate', section.id)">
        {{ section.compact }}<small v-if="section.id === 'orders' && pending" aria-hidden="true">{{ (v1Polish ? ' ' : '') + (pending > 99 ? '99+' : pending) }}</small>
      </button>
    </nav>
  </header>
</template>
