<script setup lang="ts">
import type { Component } from 'vue';

withDefaults(defineProps<{ level?: 'h1' | 'h2' | 'h3'; icon: Component; title: string }>(), { level: 'h2' });
</script>

<template>
  <component :is="level" class="dop-task-heading">
    <component :is="icon" class="dop-task-heading-icon" aria-hidden="true" focusable="false" />
    <span class="dop-task-heading-label">{{ title }}</span>
  </component>
</template>
