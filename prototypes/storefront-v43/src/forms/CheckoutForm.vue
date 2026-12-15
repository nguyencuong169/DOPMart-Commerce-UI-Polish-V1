<script setup lang="ts">
import { computed } from 'vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import { checkoutFields, type FormValues } from './validation'
import { groupDeliveryPhone } from '../domain/groupCommerce'

const props = defineProps<{ owner: string; team: boolean; places:string[]; draft: FormValues; live?:boolean }>()
defineEmits<{ valid: [values: FormValues]; forget:[place:string] }>()
const fields = computed(() => {
 const base=checkoutFields(props.team,props.live)
 if(!props.team||!props.live)return base
 return base.map(field=>field.name==='phone'?{...field,maxLength:16,rules:[(v:string)=>groupDeliveryPhone(v)?undefined:'Kiểm tra số điện thoại (8–16 ký tự).']}:
  field.name==='name'?{...field,maxLength:200}:field.name==='office'?{...field,maxLength:props.draft.note?349:500}:field)
})
</script>

<template>
  <ValidatedForm id="checkout" :owner="owner" :fields="fields" :initial-values="draft" :disclosure="{field:'note',label:'Ghi chú (tùy chọn)'}" @valid="$emit('valid', $event)">
    <template #before-fields="{values}">
      <div v-if="places.length" class="saved-places" role="group" aria-label="Điểm nhận đã lưu">
      <span v-for="place in places" :key="place"><button type="button"  :aria-pressed="values.office===place" @click="values.office=place">{{place}}</button><button type="button" :aria-label="'Xóa '+place" @click="$emit('forget',place)">×</button></span>
      </div>
    </template>
    <label v-if="!live" class="remember-place"><input type="checkbox" name="remember" :checked="draft.remember==='on'">Ghi nhớ điểm nhận trên máy này</label>
  </ValidatedForm>
</template>
