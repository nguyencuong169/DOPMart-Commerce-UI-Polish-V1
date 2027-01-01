<script setup lang="ts">
import DopAsyncButton from "./DopAsyncButton.vue";
import { nextTick, ref, useId } from 'vue';
import { LockKeyhole, X, CircleAlert, Check } from '@lucide/vue';
import { formatMoney } from '../../utils/formatMoney';
import { useNativeDialogMotion } from '../../composables/nativeDialogMotion';
const props=withDefaults(defineProps<{open?:boolean;owner:boolean;last:boolean;quantity:number;subtotal:number;busy:boolean;canConfirm:boolean;error?:string}>(),{open:true});
const v1=__STOREFRONT_DESIGN__==='v1';
const emit=defineEmits<{cancel:[];confirm:[]}>();
const dialog=ref<HTMLDialogElement|null>(null),cancelButton=ref<HTMLButtonElement|null>(null);
const titleId=useId(),descId=useId();
function close(){if(props.open&&!props.busy)emit('cancel');}
function cancel(event:Event){event.preventDefault();close();}
function backdrop(event:MouseEvent){if(event.target===dialog.value)close();}
const reserveConfirmLabels=['Đang chốt…','Chốt món'];
function confirm(){if(props.open&&!props.busy&&props.canConfirm)emit('confirm');}
const {beforeEnter,onEnter,onLeave,cancelEnter,afterLeave}=useNativeDialogMotion({
  enabled:v1,celebrate:true,
  opened:async el=>{el.showModal();await nextTick();if(props.open&&el.open)cancelButton.value?.focus();},
});
</script>

<template>
  <Teleport to="body">
    <Transition :css="false" appear @before-enter="beforeEnter" @enter="onEnter" @leave="onLeave"
      @enter-cancelled="cancelEnter" @after-leave="afterLeave">
    <dialog v-if="open" ref="dialog" class="group-ready-dialog" :data-retail="v1||undefined" :aria-labelledby="titleId" :aria-describedby="descId" :aria-modal="v1||undefined"
      @cancel="cancel" @click="backdrop">
      <div class="grd-inner" :aria-busy="busy||undefined">
        <button type="button" class="grd-close" aria-label="Đóng xác nhận chốt món" :disabled="busy" @click="close"><X :size="21" aria-hidden="true"/></button>
        <div class="grd-icon" aria-hidden="true"><LockKeyhole :size="28" :stroke-width="1.8"/></div>
        <div class="grd-title">
          <p>{{owner?'TRƯỞNG NHÓM':'THÀNH VIÊN'}}</p>
          <h2 :id="titleId">Chốt món của bạn?</h2>
        </div>
        <div class="grd-total" aria-label="Phần món cần xác nhận">
          <div><span>Số lượng</span><strong>{{quantity}} đơn vị</strong></div>
          <div><span>Tạm tính</span><strong>{{formatMoney(subtotal)}}</strong></div>
        </div>
        <div :id="descId" class="grd-warning">
          <CircleAlert :size="19" aria-hidden="true"/>
          <div><strong>Sau khi chốt, bạn không thể sửa món.</strong>
            <p v-if="owner && last">Nhóm sẽ khóa và bạn có thể kiểm tra tổng tiền để đặt đơn.</p>
            <p v-else-if="owner">Khi mọi người đã chốt, bạn tiếp tục đặt đơn cho cả nhóm.</p>
            <p v-else-if="last">Nhóm sẽ khóa. Trưởng nhóm tiếp tục đặt đơn và thanh toán.</p>
            <p v-else>Khi tất cả chốt, trưởng nhóm sẽ đặt đơn và thanh toán.</p>
            <p v-if="!quantity">Bạn đang chốt phần không có món.</p>
          </div>
        </div>
        <p v-if="error" class="grd-error" role="alert">{{error}}</p>
        <p v-else-if="!canConfirm&&!busy" class="grd-error" role="status">Đang đồng bộ nhóm. Chờ kết nối lại để chốt.</p>
        <div class="grd-actions">
          <DopAsyncButton v-if="v1" class="grd-primary purchase-btn purchase-btn-primary" variant="primary" data-dialog-cta="primary" :label="busy?'Đang chốt…':'Chốt món'" :reserve-labels="reserveConfirmLabels" :phase="busy?'pending':'idle'" :disabled="busy||!canConfirm" @click="confirm"/>
          <button v-else type="button" class="grd-primary" :disabled="busy||!canConfirm" @click="confirm"><Check :size="18" aria-hidden="true"/>{{busy?'Đang chốt…':'Chốt món'}}</button>
          <button ref="cancelButton" type="button" class="grd-secondary" :class="v1 ? ['purchase-btn','purchase-btn-outline'] : undefined" :data-dialog-cta="v1 ? 'secondary' : undefined" :disabled="busy" @click="close">Tiếp tục chọn món</button>
        </div>
      </div>
    </dialog>
    </Transition>
  </Teleport>
</template>

<style scoped>
.group-ready-dialog { box-sizing:border-box;inline-size:min(440px,calc(100vw - 28px));max-inline-size:100%;max-block-size:calc(100dvh - 28px);margin:auto;padding:0;border:1px solid var(--commerce-line);border-radius:var(--commerce-panel-radius);background:var(--commerce-paper);color:var(--commerce-ink);overflow:auto;box-shadow:0 20px 64px color-mix(in srgb,var(--commerce-ink) 24%,transparent); }
.group-ready-dialog::backdrop { background:color-mix(in srgb,var(--commerce-ink) 56%,transparent);opacity:var(--dop-dialog-backdrop-opacity,1); }
.group-ready-dialog[data-dialog-preparing] { opacity:0; }
.group-ready-dialog[data-dialog-preparing]::backdrop { opacity:0; }
.grd-inner { position:relative;display:grid;gap:16px;padding:clamp(17px,5vw,24px); }
.grd-close { position:absolute;inset:10px 10px auto auto;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:var(--commerce-control-radius);background:transparent;color:var(--commerce-muted);cursor:pointer; }
.grd-icon { display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:var(--commerce-action-soft);color:var(--commerce-action); }
.grd-title { display:grid;gap:5px; }
.grd-title p { margin:0;color:var(--commerce-muted);font-size:.74rem;letter-spacing:.04em;font-weight:700; }
.grd-title h2 { margin:0;font:var(--commerce-page-title-font);line-height:1.2;overflow-wrap:anywhere; }
.grd-total { display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;border-radius:var(--commerce-control-radius);background:var(--commerce-neutral); }
.grd-total > div { display:grid;gap:4px;min-width:0; }
.grd-total > div+div { text-align:end; }
.grd-total span { color:var(--commerce-muted);font-size:.8rem; }
.grd-total strong { font-size:1.12rem;font-weight:750;line-height:1.25;overflow-wrap:anywhere;font-variant-numeric:tabular-nums; }
.grd-warning { display:flex;gap:8px;align-items:start;padding:12px;border:1px solid var(--commerce-line);border-radius:var(--commerce-control-radius);background:var(--commerce-action-soft);font-size:.86rem;line-height:1.45; }
.grd-warning svg { flex:none;color:var(--commerce-action);margin-top:1px; }
.grd-warning strong { font-weight:750;color:var(--commerce-ink); }
.grd-warning p { margin:5px 0 0;color:var(--commerce-muted); }
.grd-error { color:var(--commerce-action);font-size:.84rem;margin:0;line-height:1.4; }
.grd-actions { display:grid;gap:8px; }
.grd-actions button { display:flex;align-items:center;justify-content:center;gap:7px;min-height:46px;padding:9px 14px;border:1px solid var(--commerce-field-line);border-radius:var(--commerce-control-radius);font:inherit;font-size:.9rem;font-weight:750;cursor:pointer; }
.grd-primary { color:var(--commerce-paper);background:var(--commerce-action);border-color:var(--commerce-action)!important; }
.grd-secondary { color:var(--commerce-ink);background:var(--commerce-paper); }
.grd-primary:hover:not(:disabled) { background:var(--commerce-action-hover); }
.grd-secondary:hover:not(:disabled) { background:var(--commerce-neutral); }
.group-ready-dialog button:disabled { opacity:.6;cursor:not-allowed; }
.group-ready-dialog button:focus-visible { outline:2px solid var(--commerce-focus);outline-offset:2px; }
.group-ready-dialog[data-retail=true] .grd-title h2 { font:var(--commerce-panel-title-font); }
</style>
