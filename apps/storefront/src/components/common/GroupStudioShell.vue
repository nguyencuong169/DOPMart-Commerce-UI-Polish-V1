<script setup lang="ts">
import { ref } from 'vue';
import BreadcrumbTrail from './BreadcrumbTrail.vue';
import '@storefront-group-studio.css';
import '@storefront-cart-workspace.css';

const props=withDefaults(defineProps<{title:string; back:string; backLabel:string; backCrumb:string; kicker?:string; stageRoom?:boolean; stageFlow?:boolean; description?:string; presentation?:'studio'|'commerce'}>(), {
  presentation:'studio',
});
const body=ref<HTMLElement>();
defineExpose({scrollTop:()=>props.presentation==='commerce'?window.scrollTo({top:0,behavior:'instant'}):body.value?.scrollTo({top:0,behavior:'instant'})});
</script>

<template>
  <main class="group-studio" :class="{ 'container cart-workspace': presentation === 'commerce', 'gs-stage-room': stageRoom, 'gs-stage-flow': stageFlow }" :data-presentation="presentation">
    <div v-if="presentation === 'commerce' && !$slots.checkout" class="gs-page-breadcrumb">
      <BreadcrumbTrail current="Đặt hàng nhóm" :parents="[{ label: backCrumb, to: back, ariaLabel: backLabel }]" />
    </div>
    <slot v-if="$slots.checkout" name="checkout" />
    <div v-else :class="presentation === 'commerce' ? 'gs-overview' : 'gs-shell-heading'">
      <div v-if="presentation === 'studio'" class="gs-page-breadcrumb">
        <BreadcrumbTrail :current="title" :parents="[{ label: backCrumb, to: back, ariaLabel: backLabel }]" />
      </div>
      <header class="gs-head">
        <div class="gs-intro">
          <p v-if="kicker" class="gs-kicker">{{ kicker }}</p>
          <h1 :class="stageRoom || stageFlow ? 'gs-room-title' : 'commerce-page-title'">{{ title }}</h1>
          <p v-if="presentation === 'commerce' && !stageRoom">{{ description || 'Mỗi người chọn món. Trưởng nhóm đặt chung.' }}</p>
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
