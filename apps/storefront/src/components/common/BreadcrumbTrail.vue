<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";

// V3 has no breadcrumb navigation, including in shared pages.
const showBreadcrumb = __STOREFRONT_DESIGN__ !== "v3";

defineProps<{ parents?: readonly { label: string; to: RouteLocationRaw; ariaLabel?: string }[]; current: string; compact?: boolean; hideHome?: boolean }>();
</script>

<template>
  <nav v-if="showBreadcrumb" class="breadcrumb-trail" :class="{ 'breadcrumb-trail--compact': compact }" aria-label="Đường dẫn">
    <ol role="list">
      <li v-if="!hideHome"><RouterLink to="/">Trang chủ</RouterLink></li>
      <li v-for="(parent, i) in parents" :key="i">
        <ChevronRight v-if="!hideHome || i > 0" :size="13" aria-hidden="true" />
        <RouterLink :to="parent.to" custom v-slot="{ href, navigate }">
          <a :href="href" :aria-label="parent.ariaLabel" @click="navigate">{{ parent.label }}</a>
        </RouterLink>
      </li>
      <li>
        <ChevronRight v-if="!hideHome || parents?.length" :size="13" aria-hidden="true" />
        <slot name="current"><span aria-current="page">{{ current }}</span></slot>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.breadcrumb-trail {
  margin-block: 0 var(--commerce-breadcrumb-gap);
  color: var(--commerce-muted);
  font: 500 var(--commerce-breadcrumb-size)/1.5 var(--font-body);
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
  ol, li { column-gap: 6px; }
}
.breadcrumb-trail--compact { margin: 0; font-size: 12px; }
.breadcrumb-trail--compact ol { align-items: center; gap: 0 6px; }
.breadcrumb-trail--compact li { align-items: center; gap: 5px; }
.breadcrumb-trail--compact svg { width: 11px; height: 11px; }
.breadcrumb-trail--compact a { display: inline-flex; align-items: center; min-height: 32px; }
@media (pointer: coarse) {
  .breadcrumb-trail--compact a { min-height: 36px; }
}
</style>
