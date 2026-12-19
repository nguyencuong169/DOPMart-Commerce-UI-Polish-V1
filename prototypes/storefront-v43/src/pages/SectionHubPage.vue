<script setup lang="ts">
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import PageSectionNav from '../components/common/PageSectionNav.vue'
defineProps<{title:string; standalone?:boolean; active?:string; description?:string; navigationLabel?:string; items?:ReadonlyArray<{id:string;title:string;icon:string;slug:string}>}>()
const emit=defineEmits<{ navigate:[id:string] }>()
</script>

<template>
  <ContentPageTemplate :title="title" :embedded="!standalone">
    <div class="v43-hub">
      <div v-if="(items && active) || description" class="v43-hub-head">
        <PageSectionNav v-if="items && active" :label="navigationLabel || title" :items="items" :active="active" @navigate="emit('navigate',$event)" />
        <p v-if="description">{{ description }}</p>
      </div>
      <slot />
    </div>
  </ContentPageTemplate>
</template>
