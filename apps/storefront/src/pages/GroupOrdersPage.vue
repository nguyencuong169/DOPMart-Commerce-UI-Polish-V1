<script setup lang="ts">
import { normalizeOrderStatus } from "../utils/customerOrders";
import { computed,onMounted,onUnmounted,ref,watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowLeft, ArrowRight, Clock3, Link, ShoppingBag, UsersRound } from '@lucide/vue';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import DopTaskHeading from '../components/common/DopTaskHeading.vue';
import { useCheckoutConnectivity } from '../composables/useCheckoutConnectivity';
import CartGroupEntry from '../components/common/CartGroupEntry.vue';
import EmptyState from '../components/common/EmptyState.vue';
import { createGroupWithRecovery, pendingGroupCreate } from '../utils/groupCreation';
import { GROUP_NAME_MAX_LENGTH, groupNameIssue } from '../utils/groupCreationIntent';
// The stage hub (V2/V3) is styled by group-studio.css. It used to arrive through
// GroupStudioShell; import it here so the hub keeps its styles without the shell.
import '@storefront-group-studio.css';
import { activeGroup,groupHistory,refreshGroupHistory,refreshGroup,restoreGroup,shoppingMode,setShoppingMode,canAddGroup } from '../stores/groupShopping';
import { formatMoney } from '../utils/formatMoney';
import { nonCancelledSellerTotal } from '../utils/v1SellerDisplay';
import * as customer from '../services/customer';
import { actions } from '../runtime/storefront';
import { groupCreateNotice, groupStageEntry, isGroupFinished, parseGroupInvite, type CreatedGroup } from '../utils/groupLifecycle';
const loading=ref(true);
const router=useRouter();
const v2=__STOREFRONT_DESIGN__ !== 'v1';
const online=useCheckoutConnectivity(!v2);
const loadedActive=ref(false);
const signedIn=customer.connected;
const remote=customer.remote;
const groupName=ref('');
const duration=ref(30);
const creating=ref(false);
const pendingCreate=ref(false);
const createError=ref('');
const nameError=ref('');
const nameInput=ref<HTMLInputElement>();
function restorePending(owner:string){
  const pending=pendingGroupCreate(owner);
  pendingCreate.value=Boolean(pending);
  nameError.value='';
  if(pending){groupName.value=pending.name;duration.value=pending.durationMinutes;createError.value='Chưa xác nhận được nhóm. Bấm tạo nhóm để kiểm tra lại.';}
  else {createError.value='';groupName.value='';duration.value=30;}
}
watch(customer.checkoutOwner,restorePending,{immediate:true});
const invite=ref('');
const inviteError=ref('');
const inviteInput=ref<HTMLInputElement>();
const current=computed(()=>signedIn.value&&activeGroup.value&&!isGroupFinished(activeGroup.value)&&
  (v2||!groupHistory.value.some(g=>g.id===activeGroup.value?.id&&isGroupFinished(g)))?activeGroup.value:null);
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
    await router.push({name:'login',query:{redirect:__STOREFRONT_DESIGN__ !== 'v1' ? groupStageEntry+'#v2-group-create' : groupStageEntry}});
    return;
  }
  nameError.value=pendingCreate.value?'':groupNameIssue(groupName.value);
  if(nameError.value){nameInput.value?.focus();return;}
  creating.value=true;
  createError.value='';
  try{
    const group=await createGroupWithRecovery<CreatedGroup>({
      name:groupName.value.trim(),durationMinutes:duration.value,
    });
    pendingCreate.value=false;
    await router.push({name:'group-order',params:{code:group.inviteCode}});
    const notice=groupCreateNotice(group);
    if(notice)actions.showToast(notice);
  }catch(error){
    const pending=pendingGroupCreate(customer.checkoutOwner.value);
    pendingCreate.value=Boolean(pending);
    if(pending){groupName.value=pending.name;duration.value=pending.durationMinutes;}
    if((error as {reason?:string})?.reason==='INVALID_GROUP_NAME'&&!pending)nameError.value=groupNameIssue(groupName.value)||'Vui lòng kiểm tra lại tên nhóm.';
    else createError.value='Chưa xác nhận được nhóm. Bấm tạo nhóm để kiểm tra lại.';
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
type ActiveRoom = {
  id: string; inviteCode: string; name: string; isOwner: boolean;
  status: 'OPEN' | 'LOCKED' | 'ORDERED'; memberCount: number;
};
const rooms = ref<ActiveRoom[]>([]);
const roomsError = ref(false);
const historyError = ref(false);
const finishedIds = computed(() => new Set(groupHistory.value.filter(isGroupFinished).map(g=>g.id)));
const otherRooms = computed(() => signedIn.value ? rooms.value.filter(room =>
  room.id !== current.value?.id && !finishedIds.value.has(room.id)) : []);
const history = computed(() => signedIn.value ? groupHistory.value.filter(g =>
  (__STOREFRONT_DESIGN__ !== 'v2' || g.isOwner) && g.status === 'ORDERED' &&
  (v2 ? g.id !== activeGroup.value?.id : finishedIds.value.has(g.id))
) : []);
const historyRows = computed(() => history.value.map(group=>{
  const order=group.order;
  const remaining=order?.status!=='cancelled'?nonCancelledSellerTotal(order?.sellerOrders):null;
  const amountLabel=order?.status==='cancelled'?'Giá trị trước khi hủy'
    :remaining!==null?'Tổng phần đơn không hủy':order?.sellerOrders?.some(part=>part.status==='cancelled')?'Tổng lúc đặt':'';
  return {...group,displayTotal:remaining??order?.total,amountLabel};
}));
const mountGroupEntry=computed(()=>!current.value&&(loadedActive.value||(!loading.value&&!roomsError.value)));
const showGroupEntry=computed(()=>mountGroupEntry.value&&!roomsError.value);
let loadSequence=0;
async function loadGroups() {
  const sequence=++loadSequence,session=customer.sessionRevision();
  loading.value = true;
  if(!signedIn.value){rooms.value=[];loadedActive.value=false;roomsError.value=historyError.value=false;loading.value=false;return;}
  if(!online.value){loading.value=false;return;}
  const [active, histories] = await Promise.allSettled([
    !v2 ? customer.request<ActiveRoom[]>('/commerce/group-orders/active') : Promise.resolve([]),
    refreshGroupHistory(), activeGroup.value ? refreshGroup() : restoreGroup(),
  ]);
  if(sequence!==loadSequence||session!==customer.sessionRevision()||!signedIn.value||!online.value)return;
  roomsError.value=active.status==='rejected';
  if(active.status==='fulfilled'){rooms.value=active.value;loadedActive.value=true;}
  historyError.value=histories.status==='rejected'||!histories.value;
  loading.value=false;
}
let stopCommerce: (()=>void)|undefined;
let refreshQueued=false;
function refreshVisible(){
  if(!online.value||!signedIn.value||document.visibilityState!=='visible')return;
  if(loading.value){refreshQueued=true;return;}
  void loadGroups();
}
watch(loading,value=>{
  if(!value&&refreshQueued){refreshQueued=false;refreshVisible();}
});

onMounted(()=>{
  void loadGroups();
  if(!v2){
    stopCommerce=customer.subscribeCustomerCommerce(kind=>{if(kind==='customer-orders'||kind==='customer-resync')refreshVisible();});
    window.addEventListener('focus',refreshVisible);
    document.addEventListener('visibilitychange',refreshVisible);
  }
});
onUnmounted(()=>{
  loadSequence++;refreshQueued=false;stopCommerce?.();
  window.removeEventListener('focus',refreshVisible);
  document.removeEventListener('visibilitychange',refreshVisible);
});
watch(online,connected=>{
  if(!connected){loadSequence++;loading.value=false;}
  else void loadGroups();
});

watch(signedIn,()=>{if(!v2){rooms.value=[];loadedActive.value=false;void loadGroups();}});
watch(()=>activeGroup.value?.id,(id,previous)=>{
  if(!v2&&previous&&!id&&signedIn.value){
    rooms.value=rooms.value.filter(room=>room.id!==previous);
    void loadGroups();
  }
});
const labels:Record<string,string>={pending:v2?"Chờ duyệt":normalizeOrderStatus("pending").label,confirmed:'Đã xác nhận',shipping:'Đang giao',completed:'Đã giao',cancelled:'Đã hủy'};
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
          <form class="v2-group-entry-form" novalidate @submit.prevent="createGroup">
            <template v-if="signedIn&&remote">
              <div class="v2-group-field">
                <label for="v2-group-name">Tên nhóm</label>
                <input id="v2-group-name" ref="nameInput" v-model="groupName" type="text" required :maxlength="GROUP_NAME_MAX_LENGTH" placeholder="Ví dụ: Team mình · chiều thứ Sáu" :disabled="creating||pendingCreate"
                  :aria-invalid="nameError?'true':undefined" :aria-describedby="nameError?'v2-group-name-error':undefined" @input="nameError && (nameError = groupNameIssue(groupName))" />
                <p v-if="nameError" id="v2-group-name-error" class="v2-group-form-error" role="alert">{{nameError}}</p>
              </div>
              <fieldset :disabled="creating||pendingCreate">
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
          <span><strong>{{g.name}}</strong><small>{{labels[g.order?.status??'']||'Đã đặt hàng'}} · {{g.isOwner?'Trưởng nhóm':'Thành viên'}}</small><small v-if="g.order">{{formatMoney(g.order.total)}}</small></span>
          <ArrowRight :size="18" aria-hidden="true" />
        </RouterLink>
      </section>
      <RouterLink to="/products" class="v2-group-hub-link" @click="setShoppingMode('personal')">Mua cá nhân <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
    </div>
  </main>
  <main v-else id="group-orders-view" class="purchase-page group-history-page">
    <div class="container v1-group-page">
      <BreadcrumbTrail current="Nhóm của tôi" :parents="[{ label:'Giỏ hàng', to:'/cart' }]" />
      <section class="purchase-panel v1-group-workspace" aria-label="Nhóm của tôi">
      <header class="v1-group-header">
        <DopTaskHeading level="h1" :icon="UsersRound" title="Nhóm của tôi" class="commerce-page-title" />
        <RouterLink v-if="!current" to="/products" class="purchase-text-link" @click="setShoppingMode('personal')">Tiếp tục mua sắm <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
        <RouterLink v-else to="/cart" class="purchase-text-link"><ArrowLeft :size="16" aria-hidden="true" /> Về giỏ hàng</RouterLink>
      </header>

      <EmptyState v-if="!online||roomsError||historyError" class="v1-group-feedback" compact variant="error" title="Chưa tải được danh sách nhóm"
        :message="!online ? 'Mất kết nối mạng. Danh sách hiện có chưa được cập nhật.' : 'Kiểm tra kết nối và thử lại.'" action-label="Thử lại" :action-busy="loading" :action-disabled="!online||loading" @action="loadGroups" />
      <p v-else-if="loading" class="v1-group-feedback" role="status">Đang tải nhóm…</p>
      <div class="v1-group-board" :class="{'has-entry':showGroupEntry,'has-history':history.length,'has-active':current||otherRooms.length}">
      <section v-if="current || otherRooms.length" class="v1-group-panel v1-group-active" aria-labelledby="group-active-title">
        <div class="purchase-panel-heading"><DopTaskHeading id="group-active-title" level="h2" :icon="UsersRound" title="Nhóm đang hoạt động" /></div>
        <RouterLink v-if="current" class="v1-group-list-row" :to="{name:'group-order',params:{code:current.inviteCode}}">
          <UsersRound class="v1-group-icon" :size="22" aria-hidden="true" />
          <span class="v1-group-list-copy"><strong>{{ current.name }}</strong><small>{{ current.members.length }} người · {{ current.isOwner ? 'Trưởng nhóm' : 'Thành viên' }}</small></span>
          <span class="v1-group-state" :data-status="current.status"><Clock3 :size="15" aria-hidden="true" /> {{ currentNote }}</span>
          <ArrowRight :size="18" aria-hidden="true"/>
        </RouterLink>
        <div v-if="current?.status==='OPEN'" class="v1-group-actions">
          <button type="button" class="purchase-btn purchase-btn-outline" :aria-pressed="shoppingMode==='personal'" @click="setShoppingMode('personal')">Mua cá nhân</button>
          <RouterLink v-if="online&&canAddGroup()" class="purchase-btn purchase-btn-primary" :to="{name:'catalog'}" @click="setShoppingMode('group')">Tiếp tục mua nhóm</RouterLink>
        </div>
        <RouterLink v-for="room in otherRooms" :key="room.id" class="v1-group-list-row"
          :to="{name:'group-order',params:{code:room.inviteCode}}">
          <UsersRound class="v1-group-icon" :size="22" aria-hidden="true" />
          <span class="v1-group-list-copy"><strong>{{ room.name }}</strong>
            <small>{{ room.memberCount }} người · {{ room.isOwner ? 'Trưởng nhóm' : 'Thành viên' }}</small>
          </span>
          <span class="v1-group-state" :data-status="room.status">{{ room.status === 'LOCKED' ? 'Đã chốt nhóm' : room.status === 'ORDERED' ? 'Đang theo dõi đơn' : 'Đang mở' }}</span>
          <ArrowRight :size="18" aria-hidden="true" />
        </RouterLink>
      </section>
      <EmptyState v-if="mountGroupEntry && online && !loading && !roomsError && !historyError && !history.length && !otherRooms.length" class="v1-group-empty" compact heading-level="h2" icon="cart"
        :title="signedIn ? 'Chưa có nhóm đang hoạt động' : 'Bạn chưa đăng nhập'"
        :message="signedIn ? 'Tạo nhóm hoặc dùng mã mời để bắt đầu.' : 'Đăng nhập để xem nhóm và lịch sử đặt hàng của bạn.'">
        <template v-if="!signedIn" #actions>
          <RouterLink :to="{ name:'login', query:{ redirect:'/group-orders' } }" class="purchase-btn purchase-btn-outline">Đăng nhập</RouterLink>
        </template>
      </EmptyState>
      <aside v-if="mountGroupEntry" v-show="showGroupEntry" class="v1-group-entry-area" aria-label="Tạo hoặc vào nhóm">
        <CartGroupEntry group-hub />
      </aside>

      <section v-if="history.length" class="v1-group-panel v1-group-history" aria-labelledby="group-history-title">
        <div class="purchase-panel-heading"><DopTaskHeading id="group-history-title" level="h2" :icon="Clock3" title="Lịch sử đơn nhóm" /></div>
        <RouterLink v-for="g in historyRows" :key="g.id" :to="{name:'group-order',params:{code:g.inviteCode}}" class="v1-group-list-row">
          <UsersRound class="v1-group-icon" :size="21" aria-hidden="true"/>
          <span class="v1-group-list-copy"><strong>{{g.name}}</strong><small><span class="v1-group-state" :data-status="g.order?.status">{{labels[g.order?.status??'']||'Đã đặt hàng'}}</span> · {{g.isOwner?'Trưởng nhóm':'Thành viên'}}<template v-if="g.amountLabel"> · {{g.amountLabel}}</template></small></span>
          <strong v-if="g.displayTotal!==undefined" class="v1-group-total">{{formatMoney(g.displayTotal)}}</strong><ArrowRight :size="18" aria-hidden="true"/>
        </RouterLink>
      </section>
      </div>
      </section>
    </div>
  </main>
</template>
