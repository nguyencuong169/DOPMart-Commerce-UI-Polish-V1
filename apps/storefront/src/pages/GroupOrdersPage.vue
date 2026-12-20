<script setup lang="ts">
import { computed,onMounted,ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, Clock3, Link, ShoppingBag, UsersRound } from '@lucide/vue';
import GroupStudioShell from '../components/common/GroupStudioShell.vue';
import { activeGroup,groupHistory,refreshGroupHistory,refreshGroup,restoreGroup,shoppingMode,setShoppingMode,canAddGroup } from '../stores/groupShopping';
import { formatMoney } from '../utils/formatMoney';
import * as customer from '../services/customer';
import { actions } from '../runtime/storefront';
import { groupCreateNotice, groupStageEntry, isGroupFinished, parseGroupInvite, type CreatedGroup } from '../utils/groupLifecycle';
const loading=ref(true);
const router=useRouter();
const v2=__STOREFRONT_DESIGN__ !== 'v1';
const signedIn=customer.connected;
const remote=customer.remote;
const groupName=ref('');
const duration=ref(30);
const creating=ref(false);
const createError=ref('');
const invite=ref('');
const inviteError=ref('');
const inviteInput=ref<HTMLInputElement>();
const current=computed(()=>signedIn.value&&activeGroup.value&&!isGroupFinished(activeGroup.value)?activeGroup.value:null);
const closingTime=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
const currentNote=computed(()=>{
  const group=current.value;
  if(!group)return '';
  if(group.status==='LOCKED')return 'Đã chốt nhóm';
  if(group.status==='ORDERED')return 'Đang theo dõi đơn';
  const deadline=new Date(group.expiresAt);
  if(!Number.isFinite(deadline.getTime()))return 'Đang mở';
  return deadline.getTime()>Date.now()? 'Chốt lúc '+closingTime.format(deadline):'Đã đến giờ chốt';
});
async function createGroup(){
  if(!remote||creating.value)return;
  if(!signedIn.value){
    await router.push({name:'login',query:{redirect:groupStageEntry+'#v2-group-create'}});
    return;
  }
  creating.value=true;
  createError.value='';
  try{
    const group=await customer.request<CreatedGroup>('/commerce/group-orders','POST',{
      name:groupName.value.trim()||'Đơn nhóm DOP Mart',durationMinutes:duration.value,
    });
    await router.push({name:'group-order',params:{code:group.inviteCode}});
    const notice=groupCreateNotice(group);
    if(notice)actions.showToast(notice);
  }catch{
    createError.value='Chưa mở được nhóm. Vui lòng thử lại.';
  }finally{creating.value=false;}
}
function enterInvite(){
  const code=parseGroupInvite(invite.value);
  if(code)void router.push({name:'group-order',params:{code}});
  else{
    inviteError.value='Mã hoặc link mời chưa hợp lệ.';
    inviteInput.value?.focus();
  }
}
const history=computed(()=>groupHistory.value.filter(g=>g.isOwner&&g.status==='ORDERED'&&g.id!==activeGroup.value?.id));
onMounted(async()=>{try{await Promise.all([refreshGroupHistory(),activeGroup.value?refreshGroup():restoreGroup()]);}finally{loading.value=false;}});
const labels:Record<string,string>={pending:'Chờ duyệt',confirmed:'Đã xác nhận',shipping:'Đang giao',completed:'Đã giao',cancelled:'Đã hủy'};
</script>

<template>
  <main v-if="v2" id="group-orders-view" class="v2-group-hub" lang="vi">
    <section class="v2-group-hub-hero" aria-labelledby="v2-group-title">
      <div class="v2-group-hub-wrap v2-group-hero-grid">
        <div class="v2-group-hub-intro">
          <p class="v2-group-kicker">ĐẶT HÀNG NHÓM</p>
          <h1 id="v2-group-title">Một người đặt.<br>Cả team chọn.</h1>
          <p class="v2-group-lead">Trưởng nhóm mở đơn và gửi link. Mỗi người tự chọn món, DOP giao chung một lần.</p>
        </div>

        <section class="v2-group-hub-panel v2-group-hub-active" :data-active="!!current" aria-labelledby="v2-group-active">
          <h2 id="v2-group-active">Nhóm đang hoạt động</h2>
          <template v-if="current">
            <RouterLink class="v2-group-room-link v2-group-active-link" :to="{name:'group-order',params:{code:current.inviteCode}}">
              <span class="v2-group-room-icon"><UsersRound :size="22" aria-hidden="true" /></span>
              <span class="v2-group-room-copy"><strong>{{current.name}}</strong><small>{{current.members.length}} người · {{current.isOwner?'Trưởng nhóm':'Thành viên'}}</small></span>
              <span class="v2-group-room-state" :data-state="current.status"><Clock3 :size="14" aria-hidden="true" /> {{currentNote}}</span>
              <ArrowRight class="v2-group-room-arrow" :size="18" aria-hidden="true" />
            </RouterLink>
          </template>
          <div v-else class="v2-group-active-empty">
            <span class="v2-group-room-icon"><UsersRound :size="21" aria-hidden="true" /></span>
            <div>
              <p v-if="!remote">Cần kết nối để mở hoặc tham gia nhóm.</p>
              <p v-else-if="!signedIn">Đăng nhập để xem nhóm của bạn.</p>
              <p v-else-if="loading" role="status">Đang tải nhóm…</p>
              <p v-else>Chưa có nhóm đang hoạt động.</p>
            </div>
          </div>
          <div class="v2-group-active-actions">
            <RouterLink :to="{name:'group-orders',hash:'#v2-group-join'}" class="gs-button"><Link :size="16" aria-hidden="true" /> Nhập mã nhóm</RouterLink>
            <RouterLink v-if="current&&canAddGroup()" class="v2-group-hub-link" :to="{name:'catalog'}" @click="setShoppingMode('group')">Tiếp tục mua nhóm <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
          </div>
        </section>

        <section id="v2-group-create" class="v2-group-hub-panel" aria-labelledby="v2-group-create-title" tabindex="-1">
          <header class="v2-group-panel-head">
            <p class="v2-group-kicker">BƯỚC 1 · TẠO NHÓM</p>
            <h2 id="v2-group-create-title">Mở đơn cho cả team</h2>
          </header>
          <form class="v2-group-entry-form" @submit.prevent="createGroup">
            <template v-if="signedIn&&remote">
              <div class="v2-group-field">
                <label for="v2-group-name">Tên nhóm</label>
                <input id="v2-group-name" v-model="groupName" type="text" maxlength="100" placeholder="Ví dụ: Team mình · chiều thứ Sáu" :disabled="creating" />
              </div>
              <fieldset :disabled="creating">
                <legend>Thời gian mở nhóm</legend>
                <div class="v2-group-duration">
                  <label v-for="minutes in [15,30,60]" :key="minutes">
                    <input v-model="duration" type="radio" name="group-duration" :value="minutes" />
                    <span>{{minutes}} phút</span>
                  </label>
                </div>
              </fieldset>
              <p class="v2-group-form-note"><ShoppingBag :size="18" aria-hidden="true" /><span>Món đủ điều kiện trong giỏ cá nhân được sao chép sang nhóm. Địa chỉ nhận chọn khi thanh toán.</span></p>
            </template>
            <p v-else-if="remote" class="v2-group-form-note"><UsersRound :size="18" aria-hidden="true" /><span>Đăng nhập để đặt tên nhóm và chọn thời gian chốt.</span></p>
            <p v-if="createError" class="v2-group-form-error" role="alert">{{createError}}</p>
            <div class="v2-group-create-actions">
              <button type="submit" class="gs-button gs-primary" :disabled="creating||!remote">
                {{creating?'Đang mở nhóm…':signedIn?'Tạo nhóm & lấy link mời':'Đăng nhập để mở nhóm'}}
                <ArrowRight :size="17" aria-hidden="true" />
              </button>
              <RouterLink :to="{name:'group-orders',hash:'#v2-group-join'}" class="v2-group-hub-link v2-group-create-join">Có mã mời?</RouterLink>
            </div>
          </form>
        </section>
      </div>
    </section>

    <div class="v2-group-hub-wrap v2-group-hub-content">
      <div class="v2-group-entry-grid">
        <section id="v2-group-join" class="v2-group-hub-panel v2-group-hub-join" aria-labelledby="v2-group-join-title" tabindex="-1">
          <p class="v2-group-kicker">ĐỒNG NGHIỆP ĐÃ MỜI?</p>
          <h2 id="v2-group-join-title">Tham gia bằng mã</h2>
          <p>Dán link hoặc nhập mã đã nhận để xem lời mời.</p>
          <form class="v2-group-entry-form" @submit.prevent="enterInvite">
            <label for="v2-group-invite">Mã mời hoặc link nhóm</label>
            <div class="v2-group-invite-fields">
              <input id="v2-group-invite" ref="inviteInput" v-model="invite" type="text" maxlength="1000" autocomplete="off" placeholder="Nhập mã hoặc dán link"
                :disabled="!remote" :aria-invalid="inviteError?'true':undefined" :aria-describedby="inviteError?'v2-group-invite-error':undefined" @input="inviteError=''" />
              <button type="submit" class="gs-button" :disabled="!remote">Xem lời mời <ArrowRight :size="17" aria-hidden="true" /></button>
            </div>
            <p v-if="inviteError" id="v2-group-invite-error" class="v2-group-form-error" role="alert">{{inviteError}}</p>
          </form>
        </section>
      </div>
      <section v-if="signedIn&&history.length" class="v2-group-hub-panel v2-group-history" aria-labelledby="v2-group-history">
        <p class="v2-group-kicker">ĐƠN ĐÃ ĐẶT</p>
        <h2 id="v2-group-history">Lịch sử đơn nhóm</h2>
        <RouterLink v-for="g in history" :key="g.id" :to="{name:'group-order',params:{code:g.inviteCode}}" class="v2-group-room-link">
          <span class="v2-group-room-icon"><UsersRound :size="20" aria-hidden="true" /></span>
          <span><strong>{{g.name}}</strong><small>{{labels[g.order?.status??'']||'Đã đặt hàng'}}</small><small v-if="g.order">{{formatMoney(g.order.total)}}</small></span>
          <ArrowRight :size="18" aria-hidden="true" />
        </RouterLink>
      </section>
      <RouterLink to="/products" class="v2-group-hub-link" @click="setShoppingMode('personal')">Mua cá nhân <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
    </div>
  </main>
  <GroupStudioShell v-else title="Nhóm của tôi" back="/cart" back-crumb="Giỏ hàng" back-label="Về giỏ hàng">
    <div class="group-history-page gs-desk">
      <section v-if="activeGroup" class="gs-desk" aria-label="Giỏ nhóm đang hoạt động">
        <h2>Nhóm đang hoạt động</h2>
        <RouterLink class="gs-history-item" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}">
          <span><strong>{{activeGroup.name}}</strong><small>{{activeGroup.status==='OPEN'?'Đang chọn món':activeGroup.status==='LOCKED'?'Đã khóa':'Đã đặt hàng'}}</small></span>
          <span>Xem nhóm</span><ArrowRight :size="16" aria-hidden="true"/>
        </RouterLink>
        <div v-if="activeGroup.status==='OPEN'" class="gs-actions">
          <button class="gs-button" :aria-pressed="shoppingMode==='personal'" @click="setShoppingMode('personal')">Mua cá nhân</button>
          <RouterLink v-if="canAddGroup()" class="gs-button" :to="{name:'catalog'}" @click="setShoppingMode('group')">Tiếp tục mua nhóm</RouterLink>
        </div>
      </section>
      <section v-if="history.length" class="gs-desk" aria-label="Lịch sử đơn nhóm">
        <h2>Lịch sử đơn nhóm</h2>
        <RouterLink v-for="g in history" :key="g.id" :to="{name:'group-order',params:{code:g.inviteCode}}" class="gs-history-item">
          <span><strong>{{g.name}}</strong><small>{{labels[g.order?.status??'']||'Đã đặt hàng'}}</small></span>
          <strong>{{formatMoney(g.order?.total??0)}}</strong><ArrowRight :size="18" aria-hidden="true"/>
        </RouterLink>
      </section>
      <p v-if="loading" class="gs-muted">Đang tải…</p>
      <p v-else-if="!activeGroup&&!history.length" class="gs-muted">Bạn chưa có đơn nhóm đang hoạt động.</p>
    </div>
    <template #footer><RouterLink to="/products" class="gs-button gs-primary" @click="setShoppingMode('personal')">Mua cá nhân</RouterLink></template>
  </GroupStudioShell>
</template>
