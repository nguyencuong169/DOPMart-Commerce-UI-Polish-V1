<script setup lang="ts">
import DopAsyncButton from './common/DopAsyncButton.vue';
import { CheckCircle2, AlertCircle, Info, X } from '@lucide/vue';
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { feedback, dismissFeedback, pauseFeedback, resumeFeedback, undoFeedback } from '../stores/feedback';
const v1=__STOREFRONT_DESIGN__==='v1';
const toast=ref<HTMLElement|null>(null);
const target=computed(()=>feedback.action==='wishlist'?'/account?tab=wishlist':'/cart');
const actionLabel=computed(()=>feedback.action==='wishlist'?'Xem yêu thích':'Xem giỏ');
let returnFocus:HTMLElement|null=null;
function onFocusIn(event:FocusEvent){
  if(event.relatedTarget instanceof HTMLElement&&!toast.value?.contains(event.relatedTarget))returnFocus=event.relatedTarget;
  pauseFeedback('toast-focus');
}
function onFocusOut(event:FocusEvent){if(!(event.relatedTarget instanceof Node&&toast.value?.contains(event.relatedTarget)))resumeFeedback('toast-focus');}
function onVisibility(){if(document.hidden)pauseFeedback('document-hidden');else resumeFeedback('document-hidden');}
function close(){
  const restore=toast.value?.contains(document.activeElement)?returnFocus:null;
  dismissFeedback();
  if(restore?.isConnected)void nextTick(()=>restore.focus({preventScroll:true}));
}
watch(()=>feedback.sequence,async()=>{
  await nextTick();
  if(!toast.value?.contains(document.activeElement))resumeFeedback('toast-focus');
});
watch(()=>feedback.visible,visible=>{
  if(!visible){resumeFeedback('toast-hover');resumeFeedback('toast-focus');returnFocus=null;}
});
onMounted(()=>{onVisibility();document.addEventListener('visibilitychange',onVisibility);});
const reserveUndoLabels=['Đang hoàn tác…','Hoàn tác'];
onBeforeUnmount(()=>{
  document.removeEventListener('visibilitychange',onVisibility);
  for(const reason of ['toast-hover','toast-focus','document-hidden'])resumeFeedback(reason);
});
</script>
<template>
  <div class="commerce233-feedback">
  <!-- Keep live regions mounted independently of the animated, visual toast. -->
  <div class="commerce27-sr-only" role="status" aria-live="polite" aria-atomic="true"><span v-if="feedback.visible&&feedback.tone!=='error'" :key="feedback.sequence">{{feedback.message}}</span></div>
  <div class="commerce27-sr-only" role="alert" aria-atomic="true"><span v-if="feedback.visible&&feedback.tone==='error'" :key="feedback.sequence">{{feedback.message}}</span></div>
  <div ref="toast" id="toast" class="toast-msg commerce27-toast" :class="{show:feedback.visible}" :data-tone="feedback.tone" :aria-hidden="!feedback.visible" :inert="!feedback.visible" @mouseenter="pauseFeedback('toast-hover')" @mouseleave="resumeFeedback('toast-hover')" @focusin="onFocusIn" @focusout="onFocusOut" @keydown.esc.stop.prevent="close">
    <div class="commerce27-toast-content">
      <template v-if="feedback.visible">
        <CheckCircle2 v-if="feedback.tone==='success'" :size="21" aria-hidden="true"/>
        <AlertCircle v-else-if="feedback.tone==='error'" :size="21" aria-hidden="true"/>
        <Info v-else :size="21" aria-hidden="true"/>
        <span :key="feedback.sequence">{{feedback.message}}</span>
      </template>
    </div>
    <DopAsyncButton v-if="v1&&feedback.visible&&feedback.undo" class="commerce215-toast-action" variant="ghost" icon="none"
      :label="feedback.undoBusy?'Đang hoàn tác…':'Hoàn tác'" :reserve-labels="reserveUndoLabels" :phase="feedback.undoBusy?'pending':'idle'"
      @click="undoFeedback(true)"/>
    <button v-else-if="feedback.visible && feedback.undo" type="button" class="commerce215-toast-action" @click="undoFeedback()">Hoàn tác</button>
    <RouterLink v-else-if="feedback.visible && feedback.action" :to="target" class="commerce215-toast-action" @click="dismissFeedback">{{actionLabel}}</RouterLink>
    <button v-if="feedback.visible" type="button" aria-label="Đóng thông báo" @click="close"><X :size="18" aria-hidden="true"/></button>
  </div>
  </div>
</template>
