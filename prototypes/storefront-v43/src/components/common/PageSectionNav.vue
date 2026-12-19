<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
defineProps<{ label:string; items:ReadonlyArray<{id:string;title:string;icon:string;slug:string}>; active:string }>()
const emit=defineEmits<{ navigate:[id:string] }>()
</script>

<template>
  <nav class="v43-section-nav" :aria-label="label">
    <a v-for="item in items" :key="item.id" :href="'#'+item.slug" :aria-current="item.id===active ? 'page' : undefined"
      @click.left.exact.prevent="item.id!==active && emit('navigate',item.id)">
      <AppIcon :name="item.icon" aria-hidden="true" />
      <span>{{ item.title }}</span>
    </a>
  </nav>
</template>
