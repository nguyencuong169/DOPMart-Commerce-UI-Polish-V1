<script setup lang="ts">
import DopTaskHeading from '../common/DopTaskHeading.vue';
import { computed } from 'vue';
import { ClipboardList, Store } from '@lucide/vue';
import { sellerSections, sellerStatus } from '../../composables/useSellerConsole';

const v1 = __STOREFRONT_DESIGN__ === 'v1';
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
          <Store :size="20" :stroke-width="1.65" aria-hidden="true" />
        </span>
        <div>
          <p v-if="!inDrawer">Gian hàng của tôi</p>
          <component :is="inDrawer ? 'h2' : 'h1'">{{ name }}</component>
        </div>
      </div>
      <DopTaskHeading v-else-if="!inDrawer && v1" level="h1" :icon="Store" title="Gian hàng của tôi" class="seller-mast-empty-title" />
      <h1 v-else-if="!inDrawer" class="seller-mast-empty-title">Gian hàng của tôi</h1>
      <div class="seller-mast-actions">
        <span v-if="name" class="seller-mast-status" :data-active="status === 'ACTIVE' && !paused" :data-status="v1Polish?(paused?'PAUSED':status):undefined">
          <span aria-hidden="true" />{{ label }}
        </span>
        <button type="button" class="seller-rules-link seller-use-button" aria-haspopup="dialog" :aria-label="v1Polish ? 'Nội quy gian hàng' : undefined" @click="emit('rules')">
          <ClipboardList :size="16" :stroke-width="1.8" aria-hidden="true" />
          <span v-if="v1Polish" class="seller-rules-label">Nội quy gian hàng</span><template v-else>Nội quy gian hàng</template>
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
