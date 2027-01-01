<script setup lang="ts">
import { computed } from 'vue';
import { LayoutGrid } from '@lucide/vue';
import DopSelect from '../common/DopSelect.vue';
import { categories } from '../../stores/catalog';
defineProps<{modelValue:string; compact?:boolean}>();
const emit=defineEmits<{"update:modelValue":[value:string]}>();
const filters=computed(()=>[{id:'all',label:'Tất cả ưu đãi'},...categories.filter(c=>c.id!=='sale'&&c.id!=='all'&&(__STOREFRONT_DESIGN__!=='v1'||c.id!=='combo')).map(c=>({id:c.id,label:c.name}))]);
const selectOptions=computed(()=>filters.value.map(f=>({value:f.id,label:f.label})));
</script><template><DopSelect v-if="compact" class="v1-select-toolbar v1-mobile-toolbar-icon" label="Danh mục ưu đãi" :show-label="false"
  :model-value="modelValue" :active="modelValue !== 'all'" :options="selectOptions"
  @change="emit('update:modelValue',String($event))">
  <template #trigger-icon><LayoutGrid class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
</DopSelect>
<div v-else class="deals-filter-pills"><button v-for="f in filters" :key="f.id" class="deal-filter-chip" :class="{active:modelValue===f.id}" :aria-pressed="modelValue===f.id" type="button" @click="emit('update:modelValue',f.id)">{{f.label}}</button></div></template>