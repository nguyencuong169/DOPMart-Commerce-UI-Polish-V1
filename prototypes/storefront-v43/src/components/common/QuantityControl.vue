<script setup lang="ts">
import IconButton from './IconButton.vue'

defineProps<{ name: string; quantity: number; limit?: number; item?: string; member?: number }>()
defineEmits<{ step: [difference: number] }>()
</script>

<template>
  <IconButton icon="minus" :label="'Giảm ' + name" :action="item ? 'quantity' : undefined"
    :data-id="item" :data-member="member" :data-diff="item ? -1 : undefined"
    :disabled="quantity <= 1" @click="$emit('step', -1)" />
  <output :aria-label="'Số lượng ' + name">{{ quantity }}</output>
  <IconButton icon="plus" :label="'Tăng ' + name" :action="item ? 'quantity' : undefined"
    :data-id="item" :data-member="member" :data-diff="item ? 1 : undefined"
    :disabled="quantity >= (limit ?? 99)" @click="$emit('step', 1)" />
</template>
