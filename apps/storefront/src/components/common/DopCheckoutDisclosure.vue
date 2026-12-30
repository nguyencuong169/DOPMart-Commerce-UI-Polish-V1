<script setup lang="ts">
import { ChevronDown } from '@lucide/vue';
import type { Component } from 'vue';
defineProps<{title:string; summary?:string; controls:string; expanded:boolean; icon:Component; invalid?:boolean}>();
defineEmits<{toggle:[]}>();
</script>
<template>
  <h2 class="dop-checkout-disclosure">
    <button type="button" :id="controls+'-toggle'" :aria-label="title" :aria-describedby="summary?controls+'-summary':undefined" :aria-expanded="expanded" :aria-controls="controls" @click="$emit('toggle')">
      <component :is="icon" class="dop-checkout-disclosure-icon" :size="20" aria-hidden="true"/>
      <span class="dop-checkout-disclosure-copy">
        <span class="dop-checkout-disclosure-title">{{title}}</span>
        <small v-if="summary" :id="controls+'-summary'" :data-invalid="invalid||undefined">{{summary}}</small>
      </span>
      <ChevronDown class="dop-checkout-disclosure-chevron" :size="18" aria-hidden="true"/>
    </button>
  </h2>
</template>
