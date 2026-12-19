<script setup lang="ts">
import { onBeforeUnmount,onMounted,ref } from 'vue'
import type { createLiveCommerce } from '../services/liveCommerce'
const props=defineProps<{commerce:ReturnType<typeof createLiveCommerce>}>()
type Preference={news:boolean;promotions:boolean}
const choices=[{key:'news',label:'Tin DOP Mart'},{key:'promotions',label:'Khuyến mãi'}] as const
const settings=ref<Preference|null>(null),busy=ref(false),message=ref('')
let live=true
async function request(key?:keyof Preference){
 if(busy.value||(key&&!settings.value))return
 const owner=props.commerce.token()
 busy.value=true;message.value=''
 try{
  const v=await props.commerce.inboxRequest<Preference>('/notification-preferences',key?'PATCH':'GET',
   key&&settings.value?{[key]:!settings.value[key]}:undefined)
  if(typeof v?.news!=='boolean'||typeof v?.promotions!=='boolean')throw Error('Tùy chọn không hợp lệ.')
  if(live&&owner===props.commerce.token()){settings.value=v;if(key)message.value='Đã lưu tùy chọn.'}
 }catch{if(live&&owner===props.commerce.token())message.value=key?'Chưa lưu được. Hãy thử lại.':'Chưa tải được tùy chọn.'}
 finally{if(live)busy.value=false}
}
onMounted(()=>void request())
onBeforeUnmount(()=>{live=false})
</script>

<template>
 <div class="v43-inbox-preferences" :aria-busy="busy">
  <p>Chỉ nhận tin trong DOP Mart. Thông báo đơn hàng không thay đổi.</p>
  <button v-for="choice in settings ? choices : []" :key="choice.key" type="button" role="switch" class="v43-preference"
    :aria-label="choice.label" :aria-checked="settings?.[choice.key]" :aria-disabled="busy" @click="request(choice.key)">
   <span class="v43-preference-copy"><span class="v43-preference-title">{{ choice.label }}</span></span>
   <span class="v43-switch-control" aria-hidden="true"><strong class="v43-switch-state">{{ settings?.[choice.key] ? 'Bật' : 'Tắt' }}</strong><span class="v43-switch-track"><span class="v43-switch-thumb" /></span></span>
  </button>
  <p v-if="busy || message" role="status">{{ busy ? (settings ? 'Đang lưu…' : 'Đang tải…') : message }}</p>
  <button v-if="!settings && !busy && message" type="button" class="notification-action" @click="request()">Thử lại</button>
 </div>
</template>
