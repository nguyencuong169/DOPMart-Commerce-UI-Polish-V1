<script setup lang="ts">
import { computed } from 'vue';
import { Check, Package, Truck, CircleCheck, CircleX, Clock3 } from '@lucide/vue';
import { orderProgress, orderStatuses, orderStatusMessage } from '../../utils/customerOrders';
const props=defineProps<{status:string;compact?:boolean}>();
const progress=computed(()=>orderProgress(props.status));
const steps=[Clock3,Package,Truck,CircleCheck];
</script>
<template>
  <div class="customer212-tracking" :class="{compact}" aria-label="Tiến trình đơn hàng">
    <div v-if="progress>=0" class="customer26-timeline">
      <div v-for="([key,label],i) in orderStatuses.slice(0,4)" :key="key" :class="{done:i<=progress}" :aria-current="i===progress?'step':undefined">
        <span><Check v-if="i<progress" :size="15" aria-hidden="true"/><component v-else :is="steps[i]" :size="16" aria-hidden="true"/></span><small>{{label}}</small>
      </div>
    </div>
    <p class="customer212-tracking-message"><CircleX v-if="progress<0&&status==='cancelled'" :size="17" aria-hidden="true"/>{{orderStatusMessage(status)}}</p>
  </div>
</template>
