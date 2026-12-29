<script setup lang="ts">
import { Minus, Plus } from "@lucide/vue";
const v1 = __STOREFRONT_DESIGN__ === "v1";
const props=withDefaults(defineProps<{modelValue:number; min?:number; max?:number; disabled?:boolean; label?:string; card?:boolean; decreaseLabel?:string; increaseLabel?:string; increaseDisabled?:boolean; increaseTitle?:string; marketPick?:boolean}>(),{min:1,max:Infinity,label:'Số lượng'});
const emit=defineEmits<{ 'update:modelValue':[value:number]; step:[delta:number,event:MouseEvent] }>();
function change(delta:number,event:MouseEvent){
  if(props.disabled || (delta>0&&props.increaseDisabled))return;
  const next=delta<0
    ? Math.max(props.min,props.modelValue+delta)
    : Math.min(props.max,Math.max(props.min,props.modelValue+delta));
  if(next!==props.modelValue && next>=props.min){emit('update:modelValue',next);emit('step',delta,event);}
}
</script>
<template>
  <div :class="card ? 'card-qty-stepper' : 'purchase-quantity'" role="group" :aria-label="label">
    <button type="button" :class="card ? 'card-qty-btn' : undefined" :disabled="disabled || modelValue<=min" :aria-label="decreaseLabel || 'Giảm '+label.toLowerCase()" @click="change(-1,$event)"><Minus v-if="v1" :size="16" aria-hidden="true"/><template v-else>−</template></button>
    <output :class="card ? 'card-qty-value' : undefined" aria-live="polite">{{ modelValue }}</output>
    <button type="button" :class="card ? 'card-qty-btn card-qty-btn--plus' : undefined" :disabled="disabled || increaseDisabled || modelValue>=max" :aria-label="increaseLabel || 'Tăng '+label.toLowerCase()" :title="increaseTitle" :data-market-pick="marketPick || undefined" @click="change(1,$event)"><Plus v-if="v1" :size="16" aria-hidden="true"/><template v-else>+</template></button>
  </div>
</template>
