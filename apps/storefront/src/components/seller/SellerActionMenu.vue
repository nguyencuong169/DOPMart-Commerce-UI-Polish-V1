<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { Ellipsis } from '@lucide/vue';
const v1 = __STOREFRONT_DESIGN__ === 'v1';

defineProps<{ label: string; disabled?: boolean; saving?: boolean }>();
const menu = ref<HTMLDetailsElement>();
const trigger = ref<HTMLElement>();
let listening = false;

function close(restoreFocus = false) {
  if (!menu.value?.open) return;
  menu.value.open = false;
  if (restoreFocus) trigger.value?.focus();
}
function pointerOutside(event: PointerEvent) {
  if (event.target instanceof Node && !menu.value?.contains(event.target)) close();
}
function syncListener() {
  const open = Boolean(menu.value?.open);
  if (open === listening) return;
  listening = open;
  if (open) document.addEventListener('pointerdown', pointerOutside, true);
  else document.removeEventListener('pointerdown', pointerOutside, true);
}
function blur(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !menu.value?.contains(event.relatedTarget)) close();
}
function escape(event: KeyboardEvent) {
  if (!menu.value?.open) return;
  event.preventDefault();
  event.stopPropagation();
  close(true);
}
onBeforeUnmount(() => document.removeEventListener('pointerdown', pointerOutside, true));
</script>

<template>
  <details ref="menu" class="seller-action-menu" @toggle="syncListener" @focusout="blur" @keydown.esc="escape">
    <summary ref="trigger" :aria-label="label" :data-action-lock="v1 && saving ? '' : undefined" :aria-disabled="disabled || undefined" @click="disabled && $event.preventDefault()">
      <Ellipsis v-if="v1" :size="20" aria-hidden="true" />
      <span v-else aria-hidden="true">⋯</span>
    </summary>
    <div class="seller-action-pop" @click="($event.target as Element)?.closest('button') && (!v1 || !($event.target as Element)?.closest('.seller-image-picker')) && close(true)">
      <slot />
    </div>
  </details>
</template>
