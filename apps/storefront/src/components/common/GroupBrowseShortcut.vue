<script setup lang="ts">
import { ArrowRight, UsersRound } from '@lucide/vue';
import { computed } from 'vue';
import { activeGroup, canAddGroup, canShopForGroup, setShoppingMode, shoppingForGroup, shoppingGroupCode } from '../../stores/groupShopping';
const props=defineProps<{ room: { code: string; label: string } | null }>();
const code=computed(()=>shoppingForGroup.value ? shoppingGroupCode.value : props.room?.code);
const groupName=computed(()=>activeGroup.value?.inviteCode===code.value ? activeGroup.value?.name : '');
</script>

<template>
  <div class="container group-browse-wrap" :data-shopping-group="shoppingForGroup || undefined">
    <span v-if="shoppingForGroup" class="group-browse-status" role="status">
      <strong data-testid="group-shopping-mode">{{canShopForGroup ? 'Đang mua cho nhóm' : 'Chưa thể thêm món vào nhóm'}}</strong>
      <span v-if="groupName"> · {{groupName}}</span>
    </span>
    <button v-if="shoppingForGroup" type="button" class="group-browse-link" @click="setShoppingMode('personal')">Mua cá nhân</button>
    <button v-else-if="room && canAddGroup()" type="button" class="group-browse-link" @click="setShoppingMode('group')">Mua nhóm</button>
    <RouterLink v-if="code" class="group-browse-link" :to="{ name: 'group-order', params: { code } }" data-testid="browse-group-shortcut">
      <UsersRound :size="17" aria-hidden="true" />
      <span>{{shoppingForGroup ? 'Xem giỏ nhóm' : 'Giỏ nhóm'}}</span><template v-if="room && room.code===code && !shoppingForGroup"><span aria-hidden="true">·</span><span class="group-browse-label">{{ room.label }}</span></template>
      <ArrowRight :size="14" aria-hidden="true" />
    </RouterLink>
  </div>
</template>

<style scoped>
.group-browse-wrap{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding-block:8px 0}
.group-browse-status{flex:1 1 15rem;color:var(--commerce-ink);font-size:.85rem;overflow-wrap:anywhere}
/* Home puts the shopping destination over campaign artwork, not a neutral surface. */
.storefront-layout[data-home-theme] .group-browse-status{
  flex-grow:0;
  color:var(--commerce-paper);
  background:var(--campaign-masthead-ink,var(--commerce-action-hover));
  border-radius:var(--commerce-control-radius);
  padding:6px 10px;
}
.group-browse-link{display:inline-flex;align-items:center;gap:7px;min-height:44px;max-width:100%;padding-inline:12px;border:1px solid var(--commerce-line);border-radius:999px;background:var(--commerce-paper);color:var(--commerce-action);font-size:.81rem;font-weight:700;text-decoration:none}
.group-browse-label{font-weight:600}
.group-browse-link svg{flex:none}
.group-browse-link:hover{color:var(--commerce-action-hover);border-color:currentColor}
.group-browse-link:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
</style>
