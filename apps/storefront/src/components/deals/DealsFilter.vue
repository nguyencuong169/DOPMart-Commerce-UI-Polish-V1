<script setup lang="ts">
import { computed } from 'vue';
import { categories } from '../../stores/catalog';
defineProps<{modelValue:string}>();
const emit=defineEmits<{"update:modelValue":[value:string]}>();
const filters=computed(()=>[{id:'all',label:'Tất cả ưu đãi'},...categories.filter(c=>c.id!=='sale'&&c.id!=='all').map(c=>({id:c.id,label:c.name}))]);
</script><template><div class="deals-filter-pills"><button v-for="f in filters" :key="f.id" class="deal-filter-chip" :class="{active:modelValue===f.id}" :aria-pressed="modelValue===f.id" type="button" @click="emit('update:modelValue',f.id)">{{f.label}}</button></div></template>