<script setup lang="ts">
import BaseButton from './common/BaseButton.vue'
import { money } from '../domain/format'
defineProps<{ feedback: { message:string; undo:boolean }; summary: () => {count:number;net:number|null} }>()
</script>
<template>
 <div v-if="feedback.message || feedback.undo" class="search-feedback" role="status">
  <span v-if="feedback.message">{{feedback.message}}</span>
  <button type="button" v-if="feedback.undo" class="undo-add" data-act="undo-add">Hoàn tác</button>
 </div>
 <BaseButton class="search-basket" :class="{ 'is-empty': !summary().count }" action="cart">
  <span>Giỏ · {{summary().count}} món</span><b v-if="summary().net!==null">{{money(summary().net ?? 0)}}</b>
 </BaseButton>
</template>
