<script setup lang="ts">defineProps<{modelValue:string}>();const emit=defineEmits<{"update:modelValue":[value:string]}>();const filters=[
                { id: 'all', label: 'Tất cả ưu đãi' },
                { id: 'combo', label: 'Combo siêu hời' },
                { id: 'drinks', label: 'Đồ uống' },
                { id: 'snacks', label: 'Snack' },
                { id: 'noodles', label: 'Mì & Ăn liền' },
                { id: 'candy', label: 'Bánh kẹo' }
              ];</script><template><div class="deals-filter-pills"><button v-for="f in filters" :key="f.id" class="deal-filter-chip" :class="{active:modelValue===f.id}" :aria-pressed="modelValue===f.id" type="button" @click="emit('update:modelValue',f.id)">{{f.label}}</button></div></template>