<script setup lang="ts">
import { nextTick, watch, useTemplateRef } from 'vue'
import { DialogContent, DialogDescription, DialogOverlay, DialogRoot, DialogTitle } from 'reka-ui'
import AppIcon from './AppIcon.vue'
import IconButton from './common/IconButton.vue'

const props = defineProps<{ initial:boolean; page?:string; menu?:boolean; signature?:boolean; purchaseStep?:number; title: string; back: string; sample: boolean; left: boolean; busy: boolean; notice: boolean; search: boolean;
  presentation?:string; localBack?:()=>void; localBackLabel?:string;
  copy: { status: string; fallback: string }; version: number }>()
const purchaseSteps = ['Giỏ hàng', 'Nhận hàng', 'Thanh toán']
const input = useTemplateRef<HTMLTextAreaElement>('copy-input')
watch(() => props.copy.fallback, async fallback => {
 if (!fallback) return
 await nextTick()
 input.value?.focus()
 input.value?.select()
})
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <DialogRoot :open="true" @update:open="open => { if (!open && !busy) emit('close') }">
    <DialogOverlay class="drawer-overlay" :class="{ 'search-overlay': search, 'menu-overlay': menu }" />
    <DialogContent id="drawer" open :data-page="page||undefined" :data-presentation="presentation" :class="{ continuing:!initial, left, 'has-notice': notice, 'search-drawer': search, 'navigation-panel': menu }"
      @open-auto-focus.prevent @close-auto-focus.prevent
      @escape-key-down="event => { if (busy || localBack) event.preventDefault(); if (!busy) localBack?.() }"
      @pointer-down-outside="event => { if (busy) event.preventDefault() }">
      <div class="dialog-head">
        <button v-if="back || localBack" type="button" class="line-btn back" :data-act="localBack ? undefined : back" :title="localBack ? (localBackLabel || 'Về chi tiết đơn') : 'Quay lại'" :aria-label="localBack ? (localBackLabel || 'Về chi tiết đơn') : 'Quay lại'" @click="localBack?.()">
          <span class="line-mark" aria-hidden="true"></span>
        </button>
        <svg v-if="menu" class="menu-brand" viewBox="0 0 246 56" aria-hidden="true" focusable="false"><use href="#logo" /></svg>
        <DialogTitle data-drawer-title tabindex="-1" :class="{ 'signature-title signature-display': signature }">{{ title }}</DialogTitle>
        <DialogDescription class="sr">{{ title }} · DOP Mart</DialogDescription>
        <IconButton v-if="!localBack" action="close" icon="close" label="Đóng" :disabled="busy" />
      </div>
      <ol v-if="purchaseStep" class="purchase-steps" :data-purchase-step="purchaseStep" aria-label="Các bước đặt hàng">
        <li v-for="(step, i) in purchaseSteps" :key="step"
          :aria-current="purchaseStep === i+1 ? 'step' : undefined" :class="{ 'step-done': i+1 < purchaseStep }">
          <span class="step-number" aria-hidden="true"><AppIcon v-if="i+1 < purchaseStep" name="tick" /><template v-else>{{ i+1 }}</template></span>
          <span><span class="sr">Bước {{ i+1 }}: </span>{{ step }}<span v-if="i+1 < purchaseStep" class="sr">, đã xong</span></span>
        </li>
      </ol>
      <div class="dialog-content">
        <div v-if="sample" class="case-bar">
          <button data-act="cases"><AppIcon name="flask" />Dữ liệu thử</button>
          <button data-act="exit-case">Thoát thử <AppIcon name="close" /></button>
        </div>
        <textarea v-if="copy.fallback" ref="copy-input" class="summary-copy" aria-label="Nội dung để sao chép" :value="copy.fallback" readonly />
        <slot v-else />
      </div>
      <div class="dialog-foot"><slot name="footer" /><small v-if="copy.status" id="copy-status" role="status">{{ copy.status }}</small></div>
    </DialogContent>
  </DialogRoot>
</template>
