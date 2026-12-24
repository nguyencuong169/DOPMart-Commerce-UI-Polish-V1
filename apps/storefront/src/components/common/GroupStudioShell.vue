<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import BreadcrumbTrail from './BreadcrumbTrail.vue';
import '@storefront-group-studio.css';
import '@storefront-cart-workspace.css';

const props=withDefaults(defineProps<{title:string; back:string; backLabel:string; backCrumb:string; kicker?:string; stageRoom?:boolean; stageFlow?:boolean; description?:string; focusState?:boolean; presentation?:'studio'|'commerce'}>(), {
  presentation:'studio',
});
const v3 = __STOREFRONT_DESIGN__ === 'v3';
const body=ref<HTMLElement>();
defineExpose({scrollTop:()=>props.presentation==='commerce'?window.scrollTo({top:0,behavior:'instant'}):body.value?.scrollTo({top:0,behavior:'instant'})});
</script>

<template>
  <main class="group-studio" :class="{ 'container cart-workspace': presentation === 'commerce', 'gs-stage-room': stageRoom, 'gs-stage-flow': stageFlow }" :data-presentation="presentation">
    <RouterLink v-if="v3 && presentation === 'commerce'" :to="back" class="gs-link gs-route-return">{{ backLabel }}</RouterLink>
    <div v-else-if="presentation === 'commerce'" class="gs-page-breadcrumb">
      <BreadcrumbTrail current="Đặt hàng nhóm" :parents="[{ label: backCrumb, to: back, ariaLabel: backLabel }]" />
    </div>
    <div v-if="!focusState" :class="presentation === 'commerce' ? 'gs-overview' : 'gs-shell-heading'">
      <RouterLink v-if="v3 && presentation === 'studio'" :to="back" class="gs-link gs-route-return">{{ backLabel }}</RouterLink>
      <div v-else-if="presentation === 'studio'" class="gs-page-breadcrumb">
        <BreadcrumbTrail :current="title" :parents="[{ label: backCrumb, to: back, ariaLabel: backLabel }]" />
      </div>
      <header class="gs-head">
        <div class="gs-intro">
          <p v-if="kicker" class="gs-kicker">{{ kicker }}</p>
          <h1 :class="stageRoom || stageFlow ? 'gs-room-title' : 'commerce-page-title'">{{ title }}</h1>
          <slot name="title-meta" />
          <p v-if="presentation === 'commerce' && !stageRoom && !stageFlow && !$slots['title-meta']">{{ description || 'Mỗi người chọn món. Trưởng nhóm đặt chung.' }}</p>
        </div>
        <slot name="tools" />
      </header>
      <slot name="progress" />
      <slot name="overview" v-if="presentation === 'commerce'" />
    </div>
    <div ref="body" class="gs-scroll"><div class="gs-inner"><slot /></div></div>
    <footer v-if="$slots.footer" class="gs-foot"><div class="gs-foot-inner"><slot name="footer" /></div></footer>
  </main>
</template>
