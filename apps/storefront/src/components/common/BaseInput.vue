<script setup lang="ts">defineProps<{modelValue:string;type?:string}>();const emit=defineEmits<{ 'update:modelValue':[value:string] }>();function update(event:Event){emit('update:modelValue',(event.target as HTMLInputElement).value);}</script>
<template><input :type="type || 'text'" :value="modelValue" @input="update" /></template>
