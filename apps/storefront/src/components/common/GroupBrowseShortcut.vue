<script setup lang="ts">
import { ArrowRight, UsersRound } from '@lucide/vue';
import { computed } from 'vue';
import { activeGroup, canAddGroup, canShopForGroup, setShoppingMode, shoppingForGroup, shoppingGroupCode } from '../../stores/groupShopping';

const props = defineProps<{ room: { code: string; label: string } | null }>();
const code = computed(() => shoppingForGroup.value ? shoppingGroupCode.value : props.room?.code);
const groupName = computed(() => activeGroup.value?.inviteCode === code.value ? activeGroup.value?.name : '');
</script>

<template>
  <div class="group-browse-wrap" :data-shopping-group="shoppingForGroup || undefined">
    <div class="group-browse-inner">
      <div v-if="shoppingForGroup" class="group-signal" role="status"
        :data-state="canShopForGroup ? 'ready' : 'paused'">
        <span class="group-signal-dot" aria-hidden="true"></span>
        <div class="group-signal-copy">
          <strong data-testid="group-shopping-mode">{{ canShopForGroup ? 'Đang mua cho nhóm' : 'Chưa thể thêm món vào nhóm' }}</strong>
          <span v-if="groupName" class="group-signal-name" :title="groupName">{{ groupName }}</span>
        </div>
      </div>
      <RouterLink v-if="code" class="group-browse-link" :class="{ 'group-browse-cart': shoppingForGroup }"
        :to="{ name: 'group-order', params: { code } }" data-testid="browse-group-shortcut"
        :aria-label="shoppingForGroup ? 'Xem giỏ nhóm' : undefined" :title="shoppingForGroup ? 'Xem giỏ nhóm' : undefined">
        <UsersRound :size="17" aria-hidden="true" />
        <span :class="{ 'group-cart-text': shoppingForGroup }">{{ shoppingForGroup ? 'Xem giỏ nhóm' : 'Giỏ nhóm' }}</span>
        <template v-if="room && room.code === code && !shoppingForGroup">
          <span aria-hidden="true">·</span><span class="group-browse-label">{{ room.label }}</span>
          <ArrowRight :size="14" aria-hidden="true" />
        </template>
      </RouterLink>
      <button v-if="shoppingForGroup" type="button" class="group-browse-link group-personal-switch" @click="setShoppingMode('personal')">Mua cá nhân</button>
      <button v-else-if="room && canAddGroup()" type="button" class="group-browse-link" @click="setShoppingMode('group')">Mua nhóm</button>
    </div>
  </div>
</template>

<style scoped>
.storefront-content > .group-browse-wrap { flex:0 0 auto; }
.group-browse-inner {
  width:min(100%, var(--commerce-masthead-width,1200px));
  margin-inline:auto;
  padding-inline:var(--commerce-page-gutter);
  box-sizing:border-box;
  display:flex;
  align-items:center;
  justify-content:flex-end;
  gap:8px;
  min-width:0;
}
.group-browse-wrap:not([data-shopping-group]) .group-browse-inner { padding-block-start:8px; flex-wrap:wrap; }
.group-browse-wrap[data-shopping-group] {
  position:sticky;
  top:calc(var(--commerce-sticky-height,56px) + 1px);
  z-index:var(--z-sticky);
  height:var(--group-signal-height,49px);
  box-sizing:border-box;
  border-block-end:1px solid var(--commerce-line);
  background:var(--commerce-paper);
}
.group-browse-wrap[data-shopping-group] .group-browse-inner { height:100%; }
.group-signal {
  --signal-tone:var(--commerce-success);
  --signal-surface:var(--commerce-success-bg);
  min-width:0;
  display:flex;
  align-items:center;
  gap:10px;
  margin-inline-end:auto;
  color:var(--signal-tone);
}
.group-signal[data-state="paused"] {
  --signal-tone:var(--commerce-status-warning);
  --signal-surface:var(--commerce-status-warning-bg);
}
.group-signal-dot {
  position:relative;
  width:8px;
  height:8px;
  margin-inline-start:4px;
  flex:none;
  border-radius:50%;
  color:var(--signal-tone);
  background:currentColor;
  box-shadow:0 0 0 3px var(--signal-surface);
}
.group-signal-dot::after {
  content:"";
  position:absolute;
  inset:-3px;
  border:1px solid currentColor;
  border-radius:inherit;
  opacity:0;
}
@media (prefers-reduced-motion:no-preference) {
  .group-signal[data-state="ready"] .group-signal-dot::after { animation:group-signal-pulse 1.45s ease-out 2; }
}
@keyframes group-signal-pulse {
  from { opacity:.46; transform:scale(.85); }
  to { opacity:0; transform:scale(1.85); }
}
.group-signal-copy { display:flex; gap:8px; align-items:baseline; min-width:0; font-size:13px; line-height:1.25; }
.group-signal-copy strong { flex:none; }
.group-signal-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--commerce-muted); }
.group-signal-name::before { content:"·"; margin-inline-end:8px; color:var(--commerce-muted); }
.group-browse-link {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  min-height:44px;
  min-width:44px;
  padding-inline:10px;
  border:0;
  border-radius:var(--commerce-control-radius);
  background:transparent;
  color:var(--commerce-action);
  font-size:.8125rem;
  font-weight:700;
  white-space:nowrap;
  text-decoration:none;
}
.group-browse-wrap:not([data-shopping-group]) .group-browse-link { border:1px solid var(--commerce-line); background:var(--commerce-paper); }
.group-browse-label { font-weight:600; }
.group-browse-link svg { flex:none; }
.group-personal-switch { color:var(--commerce-ink); }
.group-browse-link:hover { color:var(--commerce-action-hover); background:var(--commerce-action-soft); }
.group-browse-link:focus-visible { outline:2px solid var(--commerce-focus); outline-offset:-2px; }
@media (min-width:960px) {
  .group-browse-wrap[data-shopping-group] .group-browse-inner {
    width:min(calc(100% - 2 * var(--commerce-page-gutter)), var(--commerce-masthead-width,1200px));
    padding-inline:0;
  }
}
@media (max-width:767px) {
  .group-browse-inner { padding-inline:12px; gap:2px; }
  .group-signal-copy { display:grid; gap:2px; font-size:12px; }
  .group-signal-copy strong { white-space:normal; }
  .group-signal-name::before { content:none; }
  .group-cart-text { display:none; }
  .group-personal-switch { padding-inline:6px; }
}
</style>
