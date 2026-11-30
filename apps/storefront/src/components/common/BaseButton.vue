<script setup lang="ts">withDefaults(defineProps<{type?:'button'|'submit'|'reset';disabled?:boolean}>(),{type:'button'});</script>
<template><button :type="type" :disabled="disabled"><slot/></button></template>
