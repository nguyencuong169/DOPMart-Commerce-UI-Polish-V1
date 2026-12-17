<script setup lang="ts">
import { computed,onMounted,ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight } from '@lucide/vue';
import GroupStudioShell from '../components/common/GroupStudioShell.vue';
import { activeGroup,groupHistory,refreshGroupHistory,refreshGroup,restoreGroup,shoppingMode,setShoppingMode,canAddGroup } from '../stores/groupShopping';
import { formatMoney } from '../utils/formatMoney';
const loading=ref(true);
const history=computed(()=>groupHistory.value.filter(g=>g.isOwner&&g.status==='ORDERED'&&g.id!==activeGroup.value?.id));
onMounted(async()=>{try{await Promise.all([refreshGroupHistory(),activeGroup.value?refreshGroup():restoreGroup()]);}finally{loading.value=false;}});
const labels:Record<string,string>={pending:'Chờ duyệt',confirmed:'Đã xác nhận',shipping:'Đang giao',completed:'Đã giao',cancelled:'Đã hủy'};
</script>

<template>
  <GroupStudioShell title="Nhóm của tôi" back="/cart" back-crumb="Giỏ hàng" back-label="Về giỏ hàng">
    <div class="group-history-page gs-desk">
      <section v-if="activeGroup" class="gs-desk" aria-label="Giỏ nhóm đang hoạt động">
        <h2>Nhóm đang hoạt động</h2>
        <RouterLink class="gs-history-item" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}">
          <span><strong>{{activeGroup.name}}</strong><small>{{activeGroup.status==='OPEN'?'Đang chọn món':activeGroup.status==='LOCKED'?'Đã khóa':'Đã đặt hàng'}}</small></span>
          <span>Xem nhóm</span><ArrowRight :size="16" aria-hidden="true"/>
        </RouterLink>
        <div v-if="activeGroup.status==='OPEN'" class="gs-actions">
          <button class="gs-button" :aria-pressed="shoppingMode==='personal'" @click="setShoppingMode('personal')">Mua cá nhân</button>
          <RouterLink v-if="canAddGroup()" class="gs-button" :to="{name:'catalog'}" @click="setShoppingMode('group')">Tiếp tục mua nhóm</RouterLink>
        </div>
      </section>
      <section v-if="history.length" class="gs-desk" aria-label="Lịch sử đơn nhóm">
        <h2>Lịch sử đơn nhóm</h2>
        <RouterLink v-for="g in history" :key="g.id" :to="{name:'group-order',params:{code:g.inviteCode}}" class="gs-history-item">
          <span><strong>{{g.name}}</strong><small>{{labels[g.order?.status??'']||'Đã đặt hàng'}}</small></span>
          <strong>{{formatMoney(g.order?.total??0)}}</strong><ArrowRight :size="18" aria-hidden="true"/>
        </RouterLink>
      </section>
      <p v-if="loading" class="gs-muted">Đang tải…</p>
      <p v-else-if="!activeGroup&&!history.length" class="gs-muted">Bạn chưa có đơn nhóm đang hoạt động.</p>
    </div>
    <template #footer><RouterLink to="/products" class="gs-button gs-primary" @click="setShoppingMode('personal')">Mua cá nhân</RouterLink></template>
  </GroupStudioShell>
</template>
