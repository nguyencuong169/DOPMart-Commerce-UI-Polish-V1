<script setup lang="ts">
import { computed } from 'vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import { checkoutFields, type FormValues } from './validation'

const props = defineProps<{ owner: string; team: boolean; places:string[]; draft: FormValues }>()
defineEmits<{ valid: [values: FormValues]; forget:[place:string] }>()
const fields = computed(() => checkoutFields(props.team))
</script>

<template>
  <ValidatedForm v-slot="{values}" id="checkout" :owner="owner" :fields="fields" :initial-values="draft" @valid="$emit('valid', $event)">
    <div v-if="places.length" class="saved-places">
      <span v-for="place in places" :key="place"><button type="button" @click="values.office=place">{{place}}</button><button type="button" :aria-label="'Xóa '+place" @click="$emit('forget',place)">×</button></span>
    </div>
    <label class="remember-place"><input type="checkbox" name="remember" :checked="draft.remember==='on'">Ghi nhớ điểm nhận trên máy này</label>
    <div class="summary-line"><span>Thanh toán</span><b>Khi nhận hàng</b></div>
  </ValidatedForm>
</template>
