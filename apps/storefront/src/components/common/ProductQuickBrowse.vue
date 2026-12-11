<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ChevronDown, House } from '@lucide/vue';
import type { Category } from '../../types';

defineProps<{ categories: Category[]; currentId: string; currentName?: string }>();
const details = ref<HTMLDetailsElement>();
const summary = ref<HTMLElement>();

function close(restoreFocus = false) {
  if (!details.value?.open) return;
  details.value.open = false;
  if (restoreFocus) summary.value?.focus();
}
function blur(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !details.value?.contains(event.relatedTarget)) close();
}
function escape(event: KeyboardEvent) {
  if (!details.value?.open) return;
  event.stopPropagation();
  close(true);
}
</script>

<template>
  <nav class="quick-browse" aria-label="Mua sắm nhanh">
    <RouterLink class="quick-browse-home" :to="{ name: 'storefront' }">
      <House :size="17" aria-hidden="true" />Trang chủ
    </RouterLink>
    <details ref="details" class="quick-browse-details" @focusout="blur" @keydown.esc="escape">
      <summary ref="summary" :aria-label="'Danh mục: ' + (currentName || 'Tất cả')">
        <span>{{ currentName || 'Danh mục' }}</span><ChevronDown :size="17" aria-hidden="true" />
      </summary>
      <ul class="quick-browse-list">
        <li><RouterLink :to="{ name: 'storefront' }" @click="close()">Tất cả sản phẩm</RouterLink></li>
        <li v-for="category in categories" :key="category.id">
          <RouterLink :to="{ name: 'storefront', query: { category: category.id } }" @click="close()">
            {{ category.name }}<strong v-if="category.id === currentId" class="quick-browse-current">Đang xem</strong>
          </RouterLink>
        </li>
      </ul>
    </details>
  </nav>
</template>

<style scoped>
.quick-browse { display: none; }
@media (max-width: 700px) {
  .quick-browse {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px; margin-block: 10px 16px;
  }
  .quick-browse-home, .quick-browse-details summary {
    display: flex; align-items: center; justify-content: center; gap: 7px;
    min-height: 44px; padding: 5px 10px; line-height: 1.2; text-align: center;
    background: var(--commerce-paper); border: 1px solid var(--commerce-line);
    border-radius: 999px; color: var(--commerce-action); font-size: .85rem; font-weight: 700;
  }
  .quick-browse-details { position: relative; min-width: 0; }
  .quick-browse-details summary { cursor: pointer; list-style: none; }
  .quick-browse-details summary svg, .quick-browse-home svg { flex-shrink: 0; }
  .quick-browse-details summary::-webkit-details-marker { display: none; }
  .quick-browse-details summary:hover, .quick-browse-home:hover { color: var(--commerce-action-hover); }
  .quick-browse-list {
    position: absolute; z-index: 3; inset-block-end: 100%; inset-inline-end: 0;
    list-style: none; padding: 5px; margin: 0 0 5px; width: max(100%, 200px); max-width: 85vw;
    max-height: min(45dvh, 320px); overflow: auto; overscroll-behavior: contain;
    background: var(--commerce-paper); border: 1px solid var(--commerce-line); border-radius: 14px;
  }
  .quick-browse-list a {
    min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: 7px;
    color: inherit; padding-inline: 9px; text-decoration: none; border-radius: 8px;
  }
  .quick-browse-list a:hover { background: var(--commerce-canvas); }
  .quick-browse-current { color: var(--commerce-action); font-size: .72rem; }
  .quick-browse :is(a, summary):focus-visible { outline: 2px solid var(--commerce-focus); outline-offset: -2px; }
}
</style>
