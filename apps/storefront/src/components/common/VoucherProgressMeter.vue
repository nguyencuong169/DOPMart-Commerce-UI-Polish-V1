<script setup lang="ts">
import { computed } from 'vue';
import { Tag } from '@lucide/vue';
import type { VoucherProgressState } from '../../utils/voucherProgress';
const props=withDefaults(defineProps<{
  progress:VoucherProgressState|null; appliedCode?:string|null; excludedNote?:string;
  compact?:boolean; disabled?:boolean; showQuickPick?:boolean;
}>(),{compact:false,showQuickPick:false});
const emit=defineEmits<{pick:[code:string]}>();
const state=computed(()=>props.progress?(props.progress.unlocked?'unlocked':'tracking'):props.excludedNote?'excluded':'hidden');
const pct=computed(()=>Math.max(0,Math.min(100,props.progress?.pct??0)));
</script>
<template>
  <div v-if="state!=='hidden'" class="dop-voucher-meter" :class="{'dop-voucher-meter--compact':compact,'is-unlocked':state==='unlocked','cart-voucher-progress':!compact,'mini-voucher-progress':compact}" :data-state="state">
    <div class="dop-voucher-meter-head">
      <div class="dop-voucher-meter-label" role="status" aria-live="polite">
        <Tag v-if="compact" :size="14" aria-hidden="true"/><span>{{progress?.label||excludedNote}}</span>
      </div>
      <button v-if="progress?.unlocked&&appliedCode!==progress.code&&showQuickPick" type="button" class="purchase-text-link cart-voucher-quick-pick" :disabled="disabled" @click="emit('pick',progress.code)">Chọn mã</button>
    </div>
    <div v-if="progress" class="dop-voucher-meter-track" aria-hidden="true">
      <span class="dop-voucher-meter-fill" :style="{width:pct+'%'}"/>
    </div>
  </div>
</template>
