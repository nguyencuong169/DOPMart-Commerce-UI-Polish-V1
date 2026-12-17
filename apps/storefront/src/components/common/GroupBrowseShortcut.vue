<script setup lang="ts">
import { ArrowRight, UsersRound } from '@lucide/vue';
defineProps<{ room: { code: string; label: string } }>();
</script>

<template>
  <div class="container group-browse-wrap">
    <RouterLink class="group-browse-link" :to="{ name: 'group-order', params: { code: room.code } }" data-testid="browse-group-shortcut">
      <UsersRound :size="17" aria-hidden="true" />
      <span>Giỏ nhóm</span><span aria-hidden="true">·</span><span class="group-browse-label">{{ room.label }}</span>
      <ArrowRight :size="14" aria-hidden="true" />
    </RouterLink>
  </div>
</template>

<style scoped>
.group-browse-wrap{display:flex;justify-content:flex-end;padding-block:8px 0}
.group-browse-link{display:inline-flex;align-items:center;gap:7px;min-height:44px;max-width:100%;padding-inline:12px;border:1px solid var(--commerce-line);border-radius:999px;background:var(--commerce-paper);color:var(--commerce-action);font-size:.81rem;font-weight:700;text-decoration:none}
.group-browse-label{font-weight:600}
.group-browse-link svg{flex:none}
.group-browse-link:hover{color:var(--commerce-action-hover);border-color:currentColor}
.group-browse-link:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
</style>
