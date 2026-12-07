<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted } from 'vue';
import type { TicketTone } from '../../types/admin';

const props = withDefaults(
  defineProps<{
    isOpen?: boolean;
    title?: string;
    width?: string;
    tone?: TicketTone;
    footerActions?: boolean;
    busy?: boolean;
  }>(),
  {
    isOpen: true,
    title: 'CHI TIẾT',
    width: '440px',
    tone: 'neon',
    footerActions: true,
    busy: false
  }
);

const emit = defineEmits<{
  (e: 'update:isOpen', val: boolean): void;
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();

const box = ref<HTMLElement|null>(null);
let previous: HTMLElement|null = null;
function close(){ if(props.busy)return; emit('cancel'); emit('update:isOpen', false); }
watch(()=>props.isOpen, async open=>{ if(open){previous=document.activeElement as HTMLElement; await nextTick(); if(props.isOpen) box.value?.focus();}else{await nextTick();previous?.focus();previous=null;} },{immediate:true});

function handleKeydown(e: KeyboardEvent) {
  if(e.key==='Escape'){e.stopPropagation();close();}
  if(e.key==='Tab'&&box.value){const nodes=Array.from(box.value.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(n=>n.getClientRects().length);if(!nodes.length){e.preventDefault();return;}const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===box.value)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
}
onUnmounted(()=>{if(props.isOpen)previous?.focus();});
</script>

<template>
  <div
    v-if="props.isOpen"
    class="pos-modal-backdrop"
    @click.self="close"
  >
    <div ref="box" class="pos-modal-box" :class="`tone-${props.tone}`" :style="{ width: props.width }" role="dialog" aria-modal="true" aria-labelledby="pos-modal-title" :aria-busy="props.busy ? 'true' : undefined" tabindex="-1" @keydown="handleKeydown" @click.stop>
      <div class="pos-modal-head">
        <h3 id="pos-modal-title" class="pos-modal-head-title">{{ props.title }}</h3>
        <button
          type="button"
          class="pos-close-x mono"
          @click="close"
          aria-label="Đóng" :disabled="props.busy"
        >
          ✕
        </button>
      </div>
      <div class="pos-modal-body">
        <slot name="body" /><slot />
      </div>
      <div v-if="props.footerActions || $slots.footer" class="pos-modal-foot">
        <slot name="footer">
        <button type="button" class="pos-btn pos-btn--ghost" :disabled="props.busy" @click="close">Hủy</button>
        <button type="button" class="pos-btn" :class="{ 'pos-btn--primary': props.tone === 'neon', 'pos-btn--amber': props.tone === 'amber', 'pos-btn--coral': props.tone === 'coral', 'pos-btn--sky': props.tone === 'sky' }" :disabled="props.busy" @click="!props.busy && emit('confirm')">
          {{ props.busy ? "Đang xử lý…" : "Xác nhận" }}
        </button>
        </slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pos-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  background: rgba(4, 6, 9, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pos-modal-box {
  width: var(--width, 440px);
  background: var(--surface-pos);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 12px;
  padding: 20px;
}
.pos-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-modal-head-title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-close-x {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  cursor: pointer;
}
.pos-modal-body {
  padding: 16px 0;
}
.pos-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

.pos-modal-box{max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);box-sizing:border-box;display:flex;flex-direction:column;outline:none}
.pos-modal-body{overflow:auto;min-height:0;overflow-wrap:anywhere}
.pos-modal-head,.pos-modal-foot{flex-shrink:0}
.pos-modal-box.tone-coral{border-color:var(--coral)}
.tone-coral .pos-modal-head-title{color:var(--coral)}
.pos-modal-box.tone-amber{border-color:var(--amber)}
.tone-amber .pos-modal-head-title{color:var(--amber)}
.pos-modal-box.tone-sky{border-color:var(--sky)}
.tone-sky .pos-modal-head-title{color:var(--sky)}
.tone-coral .pos-btn--coral{color:var(--coral);border-color:var(--coral)}
.tone-amber .pos-btn--amber{color:var(--amber);border-color:var(--amber)}
.tone-sky .pos-btn--sky{color:var(--sky);border-color:var(--sky)}
@media(max-width:600px){.pos-modal-backdrop{align-items:flex-end}.pos-modal-box{max-width:100%;width:100%!important;border-radius:16px 16px 0 0;padding-bottom:calc(20px + env(safe-area-inset-bottom));}.pos-modal-foot button,.pos-close-x{min-height:44px}}
</style>
