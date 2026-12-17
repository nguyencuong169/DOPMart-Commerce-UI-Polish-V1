<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowLeft } from '@lucide/vue';
import '../../assets/styles/pages/group-studio.css';

const props=withDefaults(defineProps<{title:string; back:string; backLabel:string; presentation?:'studio'|'commerce'}>(), {
  presentation:'studio',
});
const body=ref<HTMLElement>();
defineExpose({scrollTop:()=>props.presentation==='commerce'?window.scrollTo({top:0,behavior:'instant'}):body.value?.scrollTo({top:0,behavior:'instant'})});
</script>

<template>
  <main class="group-studio" :data-presentation="presentation">
    <section v-if="presentation==='commerce'" class="gs-overview">
      <header class="gs-head">
        <RouterLink :to="back" class="gs-icon" :aria-label="backLabel" :title="backLabel"><ArrowLeft :size="22" aria-hidden="true"/></RouterLink>
        <div class="gs-intro">
          <span class="gs-kicker">Đặt hàng nhóm</span>
          <h1>{{title}}</h1>
          <p>Chọn món của bạn. Chủ nhóm khóa và đặt hàng chung.</p>
        </div>
        <slot name="tools" />
      </header>
      <slot name="progress" />
      <slot name="overview" />
    </section>
    <template v-else>
      <header class="gs-head">
        <RouterLink :to="back" class="gs-icon" :aria-label="backLabel" :title="backLabel"><ArrowLeft :size="22" aria-hidden="true"/></RouterLink>
        <h1>{{title}}</h1>
        <slot name="tools" />
      </header>
      <slot name="progress" />
    </template>
    <div ref="body" class="gs-scroll"><div class="gs-inner"><slot /></div></div>
    <footer v-if="$slots.footer" class="gs-foot"><div class="gs-foot-inner"><slot name="footer" /></div></footer>
  </main>
</template>
