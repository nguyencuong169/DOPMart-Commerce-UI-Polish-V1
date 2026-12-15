<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowLeft } from '@lucide/vue';
import '../../assets/styles/pages/group-studio.css';

defineProps<{title:string; back:string; backLabel:string}>();
const body=ref<HTMLElement>();
defineExpose({scrollTop:()=>body.value?.scrollTo({top:0,behavior:'instant'})});
</script>

<template>
  <main class="group-studio">
    <header class="gs-head">
      <RouterLink :to="back" class="gs-icon" :aria-label="backLabel" :title="backLabel"><ArrowLeft :size="22" aria-hidden="true"/></RouterLink>
      <h1>{{title}}</h1>
      <slot name="tools" />
    </header>
    <slot name="progress" />
    <div ref="body" class="gs-scroll"><div class="gs-inner"><slot /></div></div>
    <footer v-if="$slots.footer" class="gs-foot"><div class="gs-foot-inner"><slot name="footer" /></div></footer>
  </main>
</template>
