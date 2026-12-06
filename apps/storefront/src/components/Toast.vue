<script setup lang="ts">
import { CheckCircle2, AlertCircle, Info, X } from '@lucide/vue';
import { watch } from 'vue';
import { RouterLink } from 'vue-router';
import { feedback, dismissFeedback, pauseFeedback, resumeFeedback } from '../stores/feedback';
let hovered=false,focused=false;
function syncTimer(){if(hovered||focused)pauseFeedback();else resumeFeedback();}
function onMouseEnter(){hovered=true;syncTimer();}
function onMouseLeave(){hovered=false;syncTimer();}
function onFocusIn(){focused=true;syncTimer();}
watch(()=>feedback.visible,visible=>{if(!visible){hovered=false;focused=false;}});
watch(()=>feedback.sequence,()=>{if(hovered||focused)pauseFeedback();});
function onFocusOut(event:FocusEvent){focused=event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget);syncTimer();}
</script>
<template>
  <div id="toast" class="toast-msg commerce27-toast" :class="{show:feedback.visible}" :data-tone="feedback.tone" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave" @focusin="onFocusIn" @focusout="onFocusOut">
    <div class="commerce27-toast-content" :role="feedback.tone==='error'?'alert':'status'" :aria-live="feedback.tone==='error'?'assertive':'polite'" aria-atomic="true">
      <template v-if="feedback.visible">
        <CheckCircle2 v-if="feedback.tone==='success'" :size="21" aria-hidden="true"/>
        <AlertCircle v-else-if="feedback.tone==='error'" :size="21" aria-hidden="true"/>
        <Info v-else :size="21" aria-hidden="true"/>
        <span :key="feedback.sequence">{{feedback.message}}</span>
      </template>
    </div>
    <RouterLink v-if="feedback.visible && feedback.action==='cart'" to="/cart" class="commerce215-toast-action" @click="dismissFeedback">Xem giỏ</RouterLink>
    <button v-if="feedback.visible" type="button" aria-label="Đóng thông báo" @click="dismissFeedback"><X :size="18" aria-hidden="true"/></button>
  </div>
</template>
