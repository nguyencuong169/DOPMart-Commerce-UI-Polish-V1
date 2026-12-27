<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Tag, Cookie, Package, ArrowRight, LayoutGrid } from '@lucide/vue';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';

const props = withDefaults(
  defineProps<{
    id: string;
    name: string;
    icon?: string;
    caption?: string;
    selected?: boolean;
    count?: number;
    variant?: 'tile' | 'row' | 'pill';
  }>(),
  { variant: 'tile' },
);

const emit = defineEmits<{ select: [id: string] }>();
const categoryImage = computed(() => resolveCategoryImageUrl(props.icon));
const categoryImageFailed = ref(false);
watch(categoryImage, () => {
  categoryImageFailed.value = false;
});
</script>

<template>
  <button
    type="button"
    :class="[
      'shared-category-tile',
      variant === 'tile' ? 'cat-card' : `shared-category-tile--${variant}`,
      { active: selected, 'is-empty': variant === 'row' && count === 0 },
    ]"
    :data-category="id"
    :aria-pressed="selected"
    :aria-describedby="variant === 'row' && count !== undefined ? `category-count-${id}` : undefined"
    @click="emit('select', id)"
  >
    <span
      class="cat-art"
      :class="{ 'cat-art--image': !!(categoryImage && !categoryImageFailed) }"
    >
      <img
        v-if="categoryImage && !categoryImageFailed"
        :src="categoryImage"
        alt=""
        width="960"
        height="720"
        draggable="false"
        loading="eager"
        decoding="async"
        @error="categoryImageFailed = true"
      />
      <LayoutGrid v-else-if="id === 'all'" :size="variant === 'pill' ? 14 : 17" aria-hidden="true" />
      <Tag v-else-if="id === 'sale'" :size="variant === 'pill' ? 14 : 17" aria-hidden="true" />
      <Cookie v-else-if="id === 'candy'" :size="variant === 'pill' ? 14 : 17" aria-hidden="true" />
      <Package v-else :size="variant === 'pill' ? 14 : 17" aria-hidden="true" />
    </span>
    <span class="category-tile-copy">
      <span class="cat-label">{{ name }}</span>
      <span v-if="caption && variant === 'tile'" class="category-offer-caption">{{ caption }}</span>
    </span>
    <template v-if="count !== undefined && variant === 'row'">
      <span class="catalog-count" aria-hidden="true">{{ count }}</span>
      <span :id="`category-count-${id}`" hidden>{{ count }} sản phẩm</span>
    </template>
    <ArrowRight
      v-if="caption && variant === 'tile'"
      class="category-tile-arrow"
      :size="18"
      aria-hidden="true"
    />
  </button>
</template>

<style scoped>
.shared-category-tile {
  position: relative;
  min-width: 0;
  overflow: hidden;
}

.shared-category-tile.cat-card .cat-art.cat-art--image {
  padding: 0;
  background: transparent;
  overflow: hidden;
  border-radius: 0;
  width: 100%;
}

.shared-category-tile .cat-art :deep(img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  mix-blend-mode: normal;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  transition: transform 240ms cubic-bezier(.22, 1, .36, 1);
}

@media (hover: hover) {
  .shared-category-tile.cat-card:hover .cat-art :deep(img) {
    transform: scale(1.045);
  }
  .shared-category-tile.cat-card:hover .cat-label {
    color: var(--commerce-action);
  }
}

.shared-category-tile.cat-card .category-tile-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  width: 100%;
  box-sizing: border-box;
  position: relative;
  flex-shrink: 0;
}

.shared-category-tile.cat-card .cat-label {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.35;
  transition: color 160ms var(--ease-out);
}

.shared-category-tile .category-tile-arrow {
  color: var(--commerce-action);
  flex-shrink: 0;
  align-self: flex-end;
}

.category-offer-caption {
  font-size: var(--text-xs);
  color: var(--commerce-action);
  line-height: 1.3;
  text-align: center;
}

.shared-category-tile.cat-card[aria-pressed="true"] {
  outline: 2px solid var(--commerce-action);
  outline-offset: -2px;
}

/* Compact horizontal row variant for Catalog desktop sidebar */
.shared-category-tile--row {
  width: 100%;
  min-height: 44px;
  padding: 5px 10px 5px 6px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--commerce-ink);
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  text-align: left;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.shared-category-tile--row .cat-art {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 8px;
  background: var(--commerce-neutral);
  color: var(--commerce-muted);
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--commerce-line) 80%, transparent);
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.shared-category-tile--row .cat-art.cat-art--image {
  padding: 0;
}

.shared-category-tile--row .cat-art :deep(img) {
  transition: transform 180ms ease;
}

.shared-category-tile--row .cat-art :deep(svg) {
  width: 17px;
  height: 17px;
}

.shared-category-tile--row .category-tile-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
}

.shared-category-tile--row .cat-label {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.3;
  color: inherit;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shared-category-tile--row .catalog-count {
  flex: none;
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--commerce-neutral);
  font-size: 12px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--commerce-muted);
  transition: background-color 150ms ease, color 150ms ease;
}

/* Hover only lifts the row: the label keeps its ink colour, so red always means "selected". */
.shared-category-tile--row:hover {
  background: var(--commerce-neutral);
}

.shared-category-tile--row:hover .cat-art :deep(img) {
  transform: scale(1.06);
}

.shared-category-tile--row:hover .cat-art:not(.cat-art--image) {
  color: var(--commerce-ink);
}

.shared-category-tile--row:hover .catalog-count {
  background: var(--commerce-paper);
  color: var(--commerce-ink);
}

.shared-category-tile--row.is-empty:not([aria-pressed="true"]) {
  color: var(--commerce-muted);
}

.shared-category-tile--row.is-empty:not([aria-pressed="true"]) .cat-art {
  opacity: .55;
}

.shared-category-tile--row[aria-pressed="true"] {
  background: var(--commerce-action-soft);
  border-color: transparent;
  box-shadow: inset 3px 0 0 var(--commerce-action);
  color: var(--commerce-action-hover);
}

.shared-category-tile--row[aria-pressed="true"] .cat-label {
  font-weight: 700;
}

.shared-category-tile--row[aria-pressed="true"] .cat-art {
  border-color: color-mix(in srgb, var(--commerce-action) 35%, transparent);
}

.shared-category-tile--row[aria-pressed="true"] .cat-art:not(.cat-art--image) {
  background: var(--commerce-action);
  color: var(--commerce-paper);
  border-color: var(--commerce-action);
}

.shared-category-tile--row[aria-pressed="true"] .catalog-count {
  background: var(--commerce-action);
  color: var(--commerce-paper);
  font-weight: 700;
}

/* Compact horizontal pill variant for Catalog mobile category strip */
.shared-category-tile--pill {
  flex: 0 0 auto;
  height: 38px;
  padding: 4px 12px 4px 5px;
  border: 1px solid var(--commerce-line);
  border-radius: 9999px;
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 1px 4px color-mix(in srgb, var(--commerce-ink) 5%, transparent);
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.shared-category-tile--pill .cat-art {
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 9999px;
  background: var(--commerce-neutral);
  color: var(--commerce-muted);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.shared-category-tile--pill .cat-art :deep(svg) {
  width: 15px;
  height: 15px;
}

.shared-category-tile--pill .category-tile-copy {
  display: flex;
  align-items: center;
}

.shared-category-tile--pill .cat-label {
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  color: inherit;
  white-space: nowrap;
}

.shared-category-tile--pill[aria-pressed="true"] {
  background: var(--commerce-action);
  border-color: var(--commerce-action);
  color: var(--commerce-paper);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--commerce-action) 24%, transparent);
}

.shared-category-tile--pill[aria-pressed="true"] .cat-label {
  font-weight: 700;
}

.shared-category-tile--pill[aria-pressed="true"] .cat-art:not(.cat-art--image) {
  background: color-mix(in srgb, var(--commerce-paper) 20%, transparent);
  color: var(--commerce-paper);
}

@media (prefers-reduced-motion: reduce) {
  .shared-category-tile .cat-art :deep(img),
  .shared-category-tile.cat-card:hover .cat-art :deep(img),
  .shared-category-tile--row,
  .shared-category-tile--pill {
    transition: none;
    transform: none;
  }
}
</style>
