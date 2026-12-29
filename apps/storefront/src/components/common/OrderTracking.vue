<script setup lang="ts">
import { computed } from 'vue';
import { Check, Package, Truck, CircleCheck, CircleX, Clock3 } from '@lucide/vue';
import { orderProgress, orderStatuses, orderStatusMessage } from '../../utils/customerOrders';
const props=defineProps<{status:string;compact?:boolean}>();
const progress=computed(()=>orderProgress(props.status));
const steps=[Clock3,Package,Truck,CircleCheck];
const stepState=(index:number)=>index<progress.value || (progress.value===3&&index===3) ? 'complete' : index===progress.value ? 'current' : 'future';
</script>
<template>
  <div class="customer212-tracking" :class="{compact}" :data-order-status="status" aria-label="Tiến trình đơn hàng">
    <div v-if="compact&&progress>=0" class="customer216-tracking-compact">
      <div class="customer216-track-label"><strong>{{orderStatuses[progress]?.[1]}}</strong><span>Bước {{progress+1}}/4</span></div>
      <div class="customer216-track-bar" role="progressbar" :aria-valuenow="progress+1" :aria-valuemin="0" :aria-valuemax="4" :aria-label="orderStatuses[progress]?.[1]"><span v-for="n in 4" :key="n" :class="{done:n<=progress+1}" :data-step-state="stepState(n-1)"></span></div>
    </div>
    <div v-else-if="progress>=0" class="customer26-timeline">
      <div v-for="([key,label],i) in orderStatuses.slice(0,4)" :key="key" :class="{done:i<=progress}" :data-step-state="stepState(i)" :aria-current="i===progress?'step':undefined">
        <span><Check v-if="i<progress" :size="15" aria-hidden="true"/><component v-else :is="steps[i]" :size="16" aria-hidden="true"/></span><small>{{label}}</small>
      </div>
    </div>
    <p class="customer212-tracking-message"><CircleX v-if="progress<0&&status==='cancelled'" :size="17" aria-hidden="true"/>{{orderStatusMessage(status)}}</p>
  </div>
</template>
