<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";

defineProps<{ parents?: readonly { label: string; to: RouteLocationRaw }[]; current: string }>();
</script>

<template>
  <nav class="breadcrumb-trail" aria-label="Đường dẫn">
    <ol role="list">
      <li><RouterLink to="/">Trang chủ</RouterLink></li>
      <li v-for="(parent, i) in parents" :key="i">
        <ChevronRight :size="13" aria-hidden="true" />
        <RouterLink :to="parent.to" custom v-slot="{ href, navigate }">
          <a :href="href" @click="navigate">{{ parent.label }}</a>
        </RouterLink>
      </li>
      <li>
        <ChevronRight :size="13" aria-hidden="true" />
        <span aria-current="page">{{ current }}</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.breadcrumb-trail {
  margin-block: 0 14px;
  color: var(--commerce-muted);
  font: 500 13px/1.5 var(--font-body);
}
ol {
  display: flex;
  flex-wrap: wrap;
  column-gap: 8px;
  row-gap: 3px;
  align-items: baseline;
  padding: 0;
  margin: 0;
  list-style: none;
}
li { display: inline-flex; align-items: baseline; gap: 8px; min-width: 0; max-width: 100%; }
svg { flex: none; align-self: center; }
a, [aria-current] { min-width: 0; overflow-wrap: anywhere; }
/* Vertical padding only grows the tap area of the inline link; it does not move the line. */
a { color: inherit; text-decoration: none; padding-block: 8px; }
a:hover { color: var(--commerce-action); text-decoration: underline; text-underline-offset: 3px; }
a:focus-visible { outline: 2px solid var(--commerce-focus); outline-offset: 3px; border-radius: 2px; }
[aria-current] { color: var(--commerce-ink); font-weight: 700; }
@media (max-width: 767px) {
  .breadcrumb-trail { font-size: 12px; margin-block-end: 10px; }
  ol, li { column-gap: 6px; }
}
</style>
