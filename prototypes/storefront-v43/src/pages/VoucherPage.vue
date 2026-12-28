<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, computed } from 'vue'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import BaseButton from '../components/common/BaseButton.vue'
import AppIcon from '../components/AppIcon.vue'
import { money } from '../domain/format'
import { voucherKey, voucherLabel, watchVoucherExpiry, matchesVoucherFilter, voucherFilters, voucherStatusLabel, voucherUseLabel, type VoucherCatalog, type VoucherCatalogOffer, type VoucherFilter } from '../domain/voucherCatalog'

const props=defineProps<{
 load:()=>Promise<VoucherCatalog>
 toggle:(offer:VoucherCatalogOffer,saved:boolean)=>Promise<boolean>
 use:(offer:VoucherCatalogOffer)=>void
 wallet:()=>void
 prepaid:()=>void
 signIn:()=>void
 browseOffers:()=>void
}>()
const snapshot=ref<VoucherCatalog>()
const filter=ref<VoucherFilter>('all')
const busy=ref('')
const error=ref('')
const status=ref('')
const offers=computed(()=>snapshot.value?.offers??[])
const selectedOffers=computed(()=>{
 const rows=offers.value.filter(o=>matchesVoucherFilter(o,filter.value))
 return filter.value==='all'?rows.sort((a,b)=>Number(b.status==='available')-Number(a.status==='available')):rows
})
const filters=computed(()=>voucherFilters.filter(f=>!('personal' in f)||snapshot.value?.signedIn)
 .map(f=>({...f,count:offers.value.filter(o=>matchesVoucherFilter(o,f.id)).length})))
let attempt=0
let stopExpiry:(()=>void)|undefined
async function refresh(){
 const id=++attempt
 error.value=''
 try{
  const data=await props.load()
  if(id!==attempt)return
  snapshot.value=data
  stopExpiry?.()
  stopExpiry=watchVoucherExpiry(offers.value,o=>{o.status='expired';o.isNew=false})
  if(!data.signedIn&&(filter.value==='used'||filter.value==='unused'))filter.value='all'
 }catch{if(id===attempt)error.value='Chưa tải được trạng thái voucher. Bạn có thể thử lại.'}
}
async function toggle(o:VoucherCatalogOffer){
 if(busy.value||(!o.saved&&o.status!=='available'))return
 busy.value=voucherKey(o);status.value=''
 try{
  if(await props.toggle(o,o.saved)){
   status.value=o.saved?'Đã bỏ lưu '+voucherLabel(o)+'.':'Đã lưu '+voucherLabel(o)+' vào Ví voucher.'
   await refresh()
  }
 }catch(e){status.value=e instanceof Error&&'code' in e&&e.code==='VOUCHER_WALLET_LIMIT'?e.message:'Chưa cập nhật được '+o.code+'. Vui lòng thử lại.'}
 finally{busy.value=''}
}
const backToVoucher=()=>{if(location.hash==='#voucher')void refresh()}
const refreshOnVisible=()=>{if(document.visibilityState==='visible')backToVoucher()}
onMounted(()=>{
 void refresh()
 window.addEventListener('popstate',backToVoucher)
 document.addEventListener('visibilitychange',refreshOnVisible)
})
onBeforeUnmount(()=>{
 attempt++
 stopExpiry?.()
 window.removeEventListener('popstate',backToVoucher)
 document.removeEventListener('visibilitychange',refreshOnVisible)
})
const saving=(o:VoucherCatalogOffer)=>o.value===null?'—':o.kind==='percent'?o.value+'%':money(o.value)
</script>

<template>
  <ContentPageTemplate title="Voucher" description="Mỗi đơn 1 mã DOP, chỉ tính món lẻ nguyên giá." class="v43-voucher-page">
    <template #heading-actions>
      <div class="v43-voucher-toolbar" role="group" aria-label="Lối tắt voucher">
        <BaseButton variant="light" class="v43-voucher-offers-link" icon="discount" href="#khuyen-mai"
          @click.left.exact.prevent="browseOffers">Món giảm giá</BaseButton>
        <BaseButton variant="light" icon="ticket" @click="wallet">Ví voucher</BaseButton>
        <BaseButton variant="light" @click="prepaid">Thẻ trả trước</BaseButton>
      </div>
    </template>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="snapshot?.partnerError" role="status">Chưa tải được voucher gian hàng. <BaseButton @click="refresh">Thử lại</BaseButton></p>
    <div v-if="error" class="content-card v43-voucher-state" role="status">
      <p>{{ error }}</p><BaseButton @click="refresh">Thử lại</BaseButton>
    </div>
    <div v-else-if="!snapshot" class="content-card v43-voucher-state" role="status">Đang tải voucher…</div>
    <template v-else>
      <section v-if="offers.length" class="v43-voucher-filters" aria-label="Lọc voucher">
        <div class="v43-voucher-filter-bar">
          <div class="v43-voucher-chips" role="group" aria-label="Trạng thái voucher">
            <button v-for="item in filters" :key="item.id" type="button" :aria-pressed="filter===item.id" @click="filter=item.id">
              {{ item.label }} <span aria-hidden="true">{{ item.count }}</span>
            </button>
          </div>
          <button v-if="!snapshot.signedIn" type="button" class="v43-voucher-signin" @click="signIn">
            <AppIcon name="person" aria-hidden="true" /><span>Đăng nhập để xem mã đã dùng</span>
          </button>
          <p v-else-if="filter==='new'" class="v43-voucher-filter-note">Áp dụng trong 7 ngày qua</p>
        </div>
        <p class="sr" role="status">{{ selectedOffers.length }} mã trong mục {{ filters.find(f=>f.id===filter)?.label }}.</p>
      </section>
      <div v-if="!selectedOffers.length" class="content-card v43-voucher-state v43-voucher-empty">
        <span class="v43-voucher-empty-icon" aria-hidden="true"><AppIcon name="ticket" /></span>
        <h2>{{ !offers.length?'Hiện chưa có voucher':filter==='used'?'Bạn chưa dùng voucher nào':'Không có voucher trong mục này' }}</h2>
        <BaseButton v-if="!offers.length" @click="browseOffers">Xem sản phẩm giảm giá</BaseButton>
        <p v-else>{{ filter==='new'?'Chưa có mã mới mở trong 7 ngày qua.':'Bạn có thể chọn mục khác để xem.' }}</p>
      </div>
      <ul v-else class="v43-ticket-grid" aria-label="Danh sách voucher">
        <li v-for="offer in selectedOffers" :key="voucherKey(offer)" class="v43-ticket"
            :class="[offer.kind==='percent'?'v43-ticket--percent':'v43-ticket--amount', {'v43-ticket-unavailable':offer.status!=='available'}]"
            :data-kind="offer.kind==='percent'?'percent':'amount'" :data-voucher-status="offer.status">
          <div class="v43-ticket-stub">
            <span v-if="offer.partnerStoreId" class="v43-ticket-kind">{{offer.issuerName}}</span>
            <svg v-else class="v43-ticket-brand" viewBox="0 0 246 56" role="img" aria-label="DOP Mart"><use href="#logo" /></svg>
            <div class="v43-ticket-value">
              <span class="v43-ticket-kind">{{ offer.value===null?'Mã ưu đãi':offer.kind==='percent'?'Giảm %':'Giảm tiền' }}</span>
              <strong :class="{'v43-ticket-long':saving(offer).length>9}">{{ saving(offer) }}</strong>
              <span class="v43-ticket-availability" :data-ready="offer.status==='available'">{{ voucherStatusLabel[offer.status] }}</span>
            </div>
          </div>
          <div class="v43-ticket-body">
            <div class="v43-ticket-head">
              <div class="v43-ticket-code">
                <h2>{{ offer.code }}</h2>
                <p v-if="offer.minimum" class="v43-ticket-min"><span>Món nguyên giá từ</span> <strong>{{ money(offer.minimum) }}</strong></p>
                <p v-else class="v43-ticket-min">{{ offer.minimum===null?'Không còn thông tin điều kiện':'Chỉ món nguyên giá' }}</p>
              </div>
              <div v-if="offer.isNew||(offer.ownUses??0)>0" class="v43-ticket-flags">
                <span v-if="offer.isNew" class="v43-ticket-new"><AppIcon name="spark" aria-hidden="true" />Mới mở</span>
                <span v-if="(offer.ownUses??0)>0" class="v43-ticket-usage" data-used="true">
                  <AppIcon name="tick" aria-hidden="true" />Đã dùng {{ offer.ownUses }} lần
                </span>
              </div>
            </div>
            <div class="v43-ticket-actions" v-if="offer.status==='available'||offer.saved">
              <BaseButton variant="light" class="v43-ticket-save" :icon="offer.saved?'tick':'bookmark'"
                :disabled="!!busy" :data-saved="offer.saved" :aria-label="(offer.saved?'Bỏ lưu ':'Lưu mã ')+voucherLabel(offer)"
                :title="(offer.saved?'Bỏ lưu ':'Lưu mã ')+voucherLabel(offer)"
                @click="toggle(offer)"><span class="v43-save-label">{{ offer.saved?'Bỏ lưu':'Lưu mã' }}</span></BaseButton>
              <BaseButton v-if="offer.status==='available'" variant="main" :aria-label="voucherUseLabel(offer)+' '+voucherLabel(offer)" @click="use(offer)">{{ voucherUseLabel(offer) }}</BaseButton>
            </div>
          </div>
        </li>
      </ul>
    </template>
  </ContentPageTemplate>
</template>
