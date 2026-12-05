<script setup lang="ts">
import { PackageOpen, AlertCircle, Search, ArrowRight, RefreshCw } from '@lucide/vue';
withDefaults(defineProps<{message:string;title?:string;actionLabel?:string;variant?:'empty'|'error'|'search'}>(),{variant:'empty'});
const emit=defineEmits<{action:[]}>();
</script>
<template>
  <div class="commerce27-state" :data-state="variant" :role="variant==='error'?'alert':'status'">
    <span class="commerce27-state-icon" aria-hidden="true"><AlertCircle v-if="variant==='error'" :size="29"/><Search v-else-if="variant==='search'" :size="29"/><PackageOpen v-else :size="29"/></span>
    <h3 v-if="title">{{title}}</h3>
    <p>{{message}}</p>
    <button v-if="actionLabel" type="button" class="purchase-btn purchase-btn-outline" @click="emit('action')"><RefreshCw v-if="variant==='error'" :size="17" aria-hidden="true"/>{{actionLabel}}<ArrowRight v-if="variant!=='error'" :size="17" aria-hidden="true"/></button>
  </div>
</template>
