<script setup lang="ts">
import type {vouchers} from "../../data/dealsData";
import VoucherTicket from "../common/VoucherTicket.vue";
import {formatMoney} from "../../utils/formatMoney";
defineProps<{v:typeof vouchers[number];isSaved:boolean}>();
const emit=defineEmits<{save:[code:string,amount:number]}>();
</script><template><VoucherTicket :code="v.code" :title="v.title" :value-label="v.amount?formatMoney(v.amount):(v.desc.match(/\d+%/)?.[0]||'Ưu đãi')" :kind="v.desc.includes('phí giao')?'shipping':v.desc.includes('%')?'percent':'fixed'" :condition="v.desc" :selected="isSaved" :disabled="isSaved" :action="isSaved?'Đã lưu':'Lưu mã'" @action="emit('save',v.code,v.amount)"/></template>