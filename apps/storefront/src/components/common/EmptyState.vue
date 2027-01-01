<script setup lang="ts">
import { computed } from 'vue';
import { PackageOpen, AlertCircle, Search, ArrowRight, RefreshCw, ShoppingBasket, ShoppingBag, Heart, Ticket } from '@lucide/vue';
import DopAsyncButton from './DopAsyncButton.vue';
const props=withDefaults(defineProps<{
  message:string;
  title?:string;
  actionLabel?:string;
  actionBusy?:boolean;
  actionDisabled?:boolean;
  variant?:'empty'|'error'|'search';
  icon?:'package'|'cart'|'checkout'|'wishlist'|'voucher';
  headingLevel?:'h1'|'h2'|'h3';
  compact?:boolean;
}>(),{variant:'empty',icon:'package',headingLevel:'h3',compact:false});
const v1=__STOREFRONT_DESIGN__==='v1';
const emit=defineEmits<{action:[]}>();
const reserveActionLabels=computed(()=>['Đang tải…',props.actionLabel]);
</script>
<template>
  <div class="commerce27-state commerce29-state" :class="{ 'commerce29-state--compact': compact }" :data-state="variant">
    <div class="commerce29-state-copy" :role="variant==='error'?'alert':'status'">
      <span class="commerce27-state-icon" aria-hidden="true">
        <AlertCircle v-if="variant==='error'" :size="28"/>
        <Search v-else-if="variant==='search'" :size="28"/>
        <ShoppingBasket v-else-if="icon==='cart'" :size="28"/>
        <ShoppingBag v-else-if="icon==='checkout'" :size="28"/>
        <Heart v-else-if="icon==='wishlist'" :size="28"/>
        <Ticket v-else-if="icon==='voucher'" :size="28"/>
        <PackageOpen v-else :size="28"/>
      </span>
      <component :is="headingLevel" v-if="title" class="commerce29-state-title">{{title}}</component>
      <p>{{message}}</p>
    </div>
    <div v-if="actionLabel || $slots.actions" class="commerce29-state-actions">
      <slot name="actions">
        <DopAsyncButton v-if="actionLabel && v1 && variant==='error'" class="btn-secondary purchase-btn purchase-btn-outline"
          variant="outline" icon="refresh" :reserve-labels="reserveActionLabels" :phase="actionBusy?'checking':'idle'"
          :label="actionBusy?'Đang tải…':actionLabel" :disabled="actionDisabled" @click="emit('action')" />
        <button v-else-if="actionLabel" type="button" class="purchase-btn purchase-btn-outline" :class="{ 'btn-secondary': v1 }" @click="emit('action')"><RefreshCw v-if="variant==='error'" :size="17" aria-hidden="true"/>{{actionLabel}}<ArrowRight v-if="variant!=='error'" :size="17" aria-hidden="true"/></button>
      </slot>
    </div>
  </div>
</template>
