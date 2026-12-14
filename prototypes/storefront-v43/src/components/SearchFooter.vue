<script setup lang="ts">
import BaseButton from './common/BaseButton.vue'
import { money } from '../domain/format'
defineProps<{ feedback: { message:string; undo:boolean }; summary: () => {count:number;net:number} }>()
</script>
<template>
 <div v-if="feedback.message" class="search-feedback" role="status">
  <span>{{feedback.message}}</span>
  <button type="button" v-if="feedback.undo" class="undo-add" data-act="undo-add">Hoàn tác</button>
 </div>
 <BaseButton class="search-basket" action="cart">
  <span>Xem giỏ · {{summary().count}} món</span><b>{{money(summary().net)}}</b>
 </BaseButton>
</template>
