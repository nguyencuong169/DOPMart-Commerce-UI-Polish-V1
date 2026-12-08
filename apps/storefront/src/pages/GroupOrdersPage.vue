<script setup lang="ts">
import { computed,onMounted,ref } from 'vue';
import CommercePageHeading from '../components/common/CommercePageHeading.vue';
import { RouterLink } from 'vue-router';
import { UsersRound, ArrowRight } from '@lucide/vue';
import { activeGroup,groupHistory,refreshGroupHistory,refreshGroup,shoppingMode,setShoppingMode,canAddGroup } from '../stores/groupShopping';
import { formatMoney } from '../utils/formatMoney';
const loading=ref(true);
const history=computed(()=>groupHistory.value.filter(g=>g.isOwner&&g.status==='ORDERED'&&g.id!==activeGroup.value?.id));
onMounted(async()=>{try{await Promise.all([refreshGroupHistory(),refreshGroup()]);}finally{loading.value=false;}});
const labels:Record<string,string>={pending:'Chờ duyệt',confirmed:'Đã xác nhận',shipping:'Đang giao',completed:'Đã giao',cancelled:'Đã hủy'};
</script>
<template><main class="container purchase-page group-history-page">
<section class="page-header-surface"><CommercePageHeading kicker="DOP MART · ĐẶT NHÓM" title="Giỏ hàng nhóm" description="Quản lý nhóm đang hoạt động và theo dõi lịch sử đơn nhóm."/></section>
<section v-if="activeGroup" class="purchase-panel">
<div class="group-history-row"><UsersRound :size="24"/><div><h2>{{activeGroup.name}}</h2><p class="group-history-status" :data-status="activeGroup.status">{{activeGroup.status==='OPEN'?'Đang chọn món':activeGroup.status==='LOCKED'?'Đã khóa':'Đã đặt hàng'}}</p></div><RouterLink class="purchase-btn purchase-btn-primary" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}">Xem nhóm <ArrowRight :size="16"/></RouterLink></div>
<div v-if="activeGroup.status==='OPEN'" class="group-history-row"><button class="purchase-btn purchase-btn-outline" :aria-pressed="shoppingMode==='personal'" @click="setShoppingMode('personal')">Mua cá nhân</button><RouterLink class="purchase-btn purchase-btn-primary" to="/products" @click="setShoppingMode('group')" v-if="canAddGroup()">Tiếp tục mua nhóm</RouterLink></div>
</section>
<section v-if="history.length" class="purchase-panel"><h2>Lịch sử đơn nhóm</h2><RouterLink v-for="g in history" :key="g.id" :to="{name:'group-order',params:{code:g.inviteCode}}" class="group-history-row group-history-item"><div><strong>{{g.name}}</strong><p class="group-history-status" :data-status="g.order?.status">{{labels[g.order?.status??'']||'Đã đặt hàng'}}</p></div><strong>{{formatMoney(g.order?.total??0)}}</strong><ArrowRight :size="18"/></RouterLink></section>
<p v-if="loading">Đang tải…</p><p v-else-if="!activeGroup&&!history.length">Bạn chưa có đơn nhóm đang hoạt động.</p><RouterLink to="/products" class="purchase-btn purchase-btn-outline">Tiếp tục mua sắm</RouterLink>
</main></template>
<style scoped>
.group-history-page{width:100%;box-sizing:border-box;max-width:var(--commerce-content-max);padding-inline:var(--commerce-content-gutter);margin-inline:auto;padding-block:16px 40px;display:grid;gap:16px}.group-history-page h2,.group-history-page p{margin:0}.group-history-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-block:12px}.group-history-row>div{flex:1;min-width:0}.group-history-row p{font-size:13px;color:var(--commerce-muted);margin-top:4px}.group-history-item{border-bottom:1px solid var(--commerce-line);text-decoration:none;color:inherit}.group-history-page>.purchase-btn{justify-self:start}
.group-history-row .group-history-status{display:inline-flex;align-items:center;max-inline-size:100%;padding:var(--space-1) var(--space-2);border-radius:var(--radius-xs);background:var(--commerce-neutral);color:var(--commerce-ink);font-size:var(--text-xs);font-weight:600;overflow-wrap:anywhere}.group-history-status[data-status=OPEN],.group-history-status[data-status=completed]{background:var(--success-soft);color:var(--success)}.group-history-status[data-status=cancelled]{background:var(--error-soft);color:var(--error)}
</style>