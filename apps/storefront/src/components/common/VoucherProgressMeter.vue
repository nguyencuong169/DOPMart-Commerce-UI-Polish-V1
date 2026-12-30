<script setup lang="ts">
import { computed } from 'vue';
import { Tag } from '@lucide/vue';
import type { VoucherProgressState } from '../../utils/voucherProgress';

const props = withDefaults(defineProps<{
  progress: VoucherProgressState | null;
  appliedCode?: string | null;
  excludedNote?: string;
  compact?: boolean;
  disabled?: boolean;
  showQuickPick?: boolean;
}>(), {
  compact: false,
  showQuickPick: false,
});

const emit = defineEmits<{ pick: [code: string] }>();

const state = computed<'hidden' | 'excluded' | 'tracking' | 'unlocked'>(() => {
  if (props.progress) return props.progress.unlocked ? 'unlocked' : 'tracking';
  if (props.excludedNote) return 'excluded';
  return 'hidden';
});

const canQuickPick = computed(() =>
  Boolean(
    props.showQuickPick
    && props.progress?.unlocked
    && props.progress.code
    && props.appliedCode !== props.progress.code,
  ),
);
</script>

<template>
  <div
    v-if="state !== 'hidden'"
    class="dop-voucher-meter"
    :class="[
      compact ? 'mini-voucher-progress dop-voucher-meter--compact' : 'cart-voucher-progress',
      { 'is-unlocked': state === 'unlocked', 'is-excluded': state === 'excluded' },
    ]"
    :data-state="state"
  >
    <div :class="compact ? 'mini-voucher-head dop-voucher-meter-head' : 'cart-voucher-progress-head dop-voucher-meter-head'">
      <Tag v-if="compact" :size="14" class="dop-voucher-meter-icon" aria-hidden="true" />
      <span class="dop-voucher-meter-label" role="status" aria-live="polite">
        {{ progress ? progress.label : excludedNote }}
      </span>
      <button
        v-if="canQuickPick && progress"
        type="button"
        class="purchase-text-link cart-voucher-quick-pick"
        :disabled="disabled"
        @click="emit('pick', progress.code)"
      >
        Chọn mã
      </button>
    </div>
    <div v-if="progress" :class="compact ? 'mini-voucher-track dop-voucher-meter-track' : 'cart-voucher-track dop-voucher-meter-track'" aria-hidden="true">
      <span
        :class="compact ? 'mini-voucher-fill dop-voucher-meter-fill' : 'cart-voucher-fill dop-voucher-meter-fill'"
        :style="{ transform: `scaleX(${Math.max(0, Math.min(100, progress.pct)) / 100})` }"
      ></span>
    </div>
  </div>
</template>

<style scoped>
.dop-voucher-meter {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
}
.dop-voucher-meter--compact {
  gap: 6px;
  padding: 9px var(--space-3);
}
.dop-voucher-meter[data-state="unlocked"] {
  background: var(--status-success-bg);
  border-color: var(--commerce-success-line);
}
.dop-voucher-meter-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--text-label);
  line-height: 1.4;
  font-weight: var(--font-semibold);
  color: var(--text-primary);
}
.dop-voucher-meter--compact .dop-voucher-meter-head {
  justify-content: flex-start;
}
.dop-voucher-meter-icon {
  flex: none;
  margin-top: 2px;
  color: var(--cta-primary-bg);
}
.dop-voucher-meter[data-state="unlocked"] .dop-voucher-meter-head,
.dop-voucher-meter[data-state="unlocked"] .dop-voucher-meter-icon {
  color: var(--status-success-text);
}
.dop-voucher-meter[data-state="excluded"] .dop-voucher-meter-head {
  color: var(--text-muted);
}
.dop-voucher-meter-label {
  min-width: 0;
  flex: 1;
}
.dop-voucher-meter-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--border-subtle);
  overflow: hidden;
}
.dop-voucher-meter-fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--cta-primary-bg);
  transform-origin: left center;
  transition: transform var(--motion-normal) var(--ease-out);
}
.dop-voucher-meter[data-state="unlocked"] .dop-voucher-meter-fill {
  background: var(--status-success-text);
}
@media (prefers-reduced-motion: reduce) {
  .dop-voucher-meter-fill {
    transition: none;
  }
}
</style>
