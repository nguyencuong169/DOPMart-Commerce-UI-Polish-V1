<script setup lang="ts">
import { computed } from 'vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import { checkoutFields, type FormValues } from './validation'

const props = defineProps<{ owner: string; team: boolean; places:string[]; draft: FormValues }>()
defineEmits<{ valid: [values: FormValues]; forget:[place:string] }>()
const fields = computed(() => checkoutFields(props.team))
</script>

<template>
  <ValidatedForm id="checkout" :owner="owner" :fields="fields" :initial-values="draft" :disclosure="{field:'note',label:'Ghi chú (tùy chọn)'}" @valid="$emit('valid', $event)">
    <template #before-fields="{values}">
      <div v-if="places.length" class="saved-places" role="group" aria-label="Điểm nhận đã lưu">
      <span v-for="place in places" :key="place"><button type="button"  :aria-pressed="values.office===place" @click="values.office=place">{{place}}</button><button type="button" :aria-label="'Xóa '+place" @click="$emit('forget',place)">×</button></span>
      </div>
    </template>
    <label class="remember-place"><input type="checkbox" name="remember" :checked="draft.remember==='on'">Ghi nhớ điểm nhận trên máy này</label>
  </ValidatedForm>
</template>
