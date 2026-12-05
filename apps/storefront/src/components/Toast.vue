<script setup lang="ts">
import { CheckCircle2, AlertCircle, Info, X } from '@lucide/vue';
import { feedback, dismissFeedback } from '../stores/feedback';
</script>
<template>
  <div id="toast" class="toast-msg commerce27-toast" :class="{show:feedback.visible}" :data-tone="feedback.tone">
    <div class="commerce27-toast-content" :role="feedback.tone==='error'?'alert':'status'" :aria-live="feedback.tone==='error'?'assertive':'polite'" aria-atomic="true">
      <template v-if="feedback.visible">
        <CheckCircle2 v-if="feedback.tone==='success'" :size="21" aria-hidden="true"/>
        <AlertCircle v-else-if="feedback.tone==='error'" :size="21" aria-hidden="true"/>
        <Info v-else :size="21" aria-hidden="true"/>
        <span :key="feedback.sequence">{{feedback.message}}</span>
      </template>
    </div>
    <button v-if="feedback.visible" type="button" aria-label="Đóng thông báo" @click="dismissFeedback"><X :size="18" aria-hidden="true"/></button>
  </div>
</template>
