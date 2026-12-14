<script setup lang="ts">
import type {Group} from '../domain/session'
import AppIcon from './AppIcon.vue'
defineProps<{ group: Group }>()
const time=(t:number)=>new Date(t).toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'})
</script>
<template>
 <div class="session-tools">
  <span v-if="group.guest" role="status">{{group.status || 'Chưa gửi lựa chọn'}} · Hạn {{time(group.until!)}}</span>
  <button v-else-if="!group.locked" type="button" data-act="team-options"><AppIcon name="clock"/>{{group.deadline?'Chốt lúc '+time(group.deadline):'Đặt giờ chốt'}}</button>
  <span v-else-if="group.deadline && group.deadline<=Date.now()">Đã đến giờ chốt</span>
  <button v-for="(part,i) in group.queue" :key="part.who" type="button" data-act="review-part" :data-id="i" class="review-trigger">
   <span>{{part.name}} · {{Object.values(part.items).reduce((sum,n)=>sum+n,0)}} món</span><b>Chờ duyệt</b>
  </button>
 </div>
</template>
