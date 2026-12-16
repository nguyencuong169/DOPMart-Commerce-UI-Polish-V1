<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseButton from './common/BaseButton.vue'

const props = defineProps<{
 options: { id:string; label:string }[]
 initial?: string
}>()
const emit = defineEmits<{ add:[id:string] }>()
const selected = ref(props.initial ?? '')
const allowed = computed(() => props.options.some(option => option.id === selected.value))
</script>

<template>
 <form class="stack group-product-picker" @submit.prevent="allowed && emit('add', selected)">
  <h3>Chọn món</h3>
  <div class="field">
   <label for="live-group-product">Chọn sản phẩm</label>
   <select id="live-group-product" v-model="selected" name="product" required>
    <option value="">Chọn sản phẩm</option>
    <option v-for="option in options" :key="option.id" :value="option.id">{{ option.label }}</option>
   </select>
  </div>
  <BaseButton type="submit" variant="light" :disabled="!allowed">Thêm món</BaseButton>
 </form>
</template>
