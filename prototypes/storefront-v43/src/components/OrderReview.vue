<script setup lang="ts">
import {itemFor} from '../domain/catalog'
import {money} from '../domain/format'
import type {CartItems} from '../domain/cart'
import ItemPhoto from './ItemPhoto.vue'
defineProps<{quantities:CartItems;notes:string[]}>()
</script>
<template>
 <p>Thêm vào giỏ cá nhân theo giá hiện tại. Mã giảm giá của đơn trước sẽ không tự áp dụng.</p>
 <p v-for="note in notes" :key="note" class="message attention">{{note}}</p>
 <div v-for="(n,id) in quantities" :key="id" class="row">
  <ItemPhoto :item="id"/>
  <div class="line-text"><b>{{n}} × {{itemFor(id).name}}</b><small>{{itemFor(id).unit}}</small></div>
  <strong>{{money(n*itemFor(id).price)}}</strong>
 </div>
</template>
