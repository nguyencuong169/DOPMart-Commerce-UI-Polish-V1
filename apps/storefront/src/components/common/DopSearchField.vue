<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { Search, X } from '@lucide/vue';

const value=defineModel<string>({required:true});
const props=defineProps<{label:string; placeholder?:string; clearLabel?:string; maxlength?:number}>();
const input=ref<HTMLInputElement|null>(null);
async function clear(){
  value.value='';
  await nextTick();
  input.value?.focus({preventScroll:true});
}
defineExpose({
  focus:(options?:FocusOptions)=>input.value?.focus(options),
  scrollIntoView:(options?:ScrollIntoViewOptions)=>input.value?.scrollIntoView(options),
});
</script>

<template>
  <div class="dop-search-field">
    <Search :size="18" aria-hidden="true" />
    <input ref="input" v-model="value" type="search" :maxlength="maxlength"
      :aria-label="props.label" :placeholder="placeholder" enterkeyhint="search" autocomplete="off" />
    <button v-if="value" class="customer216-clear" type="button"
      :aria-label="clearLabel || 'Xóa từ khóa tìm kiếm'" @click="clear">
      <X :size="17" aria-hidden="true"/>
    </button>
  </div>
</template>
