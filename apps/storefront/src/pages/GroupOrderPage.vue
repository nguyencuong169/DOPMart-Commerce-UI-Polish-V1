<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { ArrowLeft, Check, Clock3, Copy, LockKeyhole, Plus, ShoppingBag, UsersRound } from "@lucide/vue";
import * as customer from "../services/customer";
import { products, loadProducts } from "../stores/catalog";
import { actions } from "../runtime/storefront";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";

type GroupItem = { id:string; productId:string; quantity:number; product:{id:string;name:string;price:number;artType:string;active:boolean;inventory?:{quantity:number}} };
type GroupMember = { id:string; customerId:string; isMe?:boolean; customer:{id:string;name:string}; items:GroupItem[] };
type Group = { id:string; inviteCode:string; name:string; status:string; expiresAt:string; createdAt:string; ownerId:string; owner:{id:string;name:string}; isOwner:boolean; isMember:boolean; members:GroupMember[]; items:GroupItem[]; total:number; itemCount:number; orderId?:string|null };
type Quote = {subtotal:number;shippingFee:number;discount:number;total:number};
const route=useRoute(),router=useRouter();
const code=computed(()=>String(route.params.code||""));
const group=ref<Group|null>(null),loading=ref(true),busy=ref(false),failure=ref("");
const selectedProduct=ref(""),voucher=ref(""),quote=ref<Quote|null>(null);
const delivery=ref({recipient:"",phone:"",address:""});
const now=ref(Date.now());
let ticker:number|undefined,poller:number|undefined;
const remaining=computed(()=>Math.max(0,new Date(group.value?.expiresAt||0).getTime()-now.value));
const remainingLabel=computed(()=>{const seconds=Math.ceil(remaining.value/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");});
const isOpen=computed(()=>group.value?.status==="OPEN"&&remaining.value>0);
const myMember=computed(()=>group.value?.members?.find(m=>m.isMe));
const myItems=computed(()=>myMember.value?.items||[]);
const eligibleProducts=computed(()=>products.filter(p=>p.category!=="combo"&&(p.inventory?.quantity??0)>0));
const groupTotal=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity*i.product.price,0)||0);
const groupQuantity=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity,0)||0);
const statusLabels:Record<string,string>={OPEN:"Đang mở",LOCKED:"Đã chốt nhóm",ORDERED:"Đã đặt hàng",EXPIRED:"Đã hết thời gian"};
const statusLabel=computed(()=>statusLabels[group.value?.status||""]||"Không xác định");
async function loadGroup(){
  if(!code.value)return;
  if(!group.value)loading.value=true;failure.value="";
  try{
    const preview=await customer.request<any>("/commerce/group-orders/invite/"+encodeURIComponent(code.value));
    group.value=preview;

  }catch{if(customer.remote&&!customer.connected.value){void router.push({name:"login",query:{redirect:route.fullPath}});return;}failure.value="Không tải được nhóm. Link có thể không còn hợp lệ hoặc phiên đăng nhập đã hết hạn.";}
  finally{loading.value=false;}
}
async function joinGroup(){
  busy.value=true;failure.value="";
  try{group.value=await customer.request<Group>("/commerce/group-orders/join","POST",{inviteCode:code.value});}
  catch{failure.value="Nhóm đã đóng hoặc link mời không còn hợp lệ.";}
  finally{busy.value=false;}
}
async function setQuantity(productId:string,quantity:number){
  if(!group.value||!isOpen.value||busy.value)return;
  busy.value=true;failure.value="";
  try{await customer.request("/commerce/group-orders/"+group.value.id+"/items/"+encodeURIComponent(productId),"PUT",{quantity});await loadGroup();}
  catch{failure.value="Không cập nhật được số lượng. Có thể tồn kho không đủ hoặc nhóm đã chốt.";}
  finally{busy.value=false;}
}
async function addSelected(){
  if(!selectedProduct.value)return;
  const current=myItems.value.find(i=>i.productId===selectedProduct.value)?.quantity||0;
  await setQuantity(selectedProduct.value,current+1);
}
async function closeGroup(){
  if(!group.value?.isOwner||!isOpen.value||busy.value)return;
  if(!window.confirm("Chốt nhóm sẽ khóa sản phẩm và số lượng của tất cả thành viên. Tiếp tục?"))return;
  busy.value=true;
  try{group.value=await customer.request<Group>("/commerce/group-orders/"+group.value.id+"/close","POST",{});await previewQuote();}
  catch{failure.value="Chưa thể chốt nhóm. Kiểm tra thời hạn và thử lại.";}
  finally{busy.value=false;}
}
async function extendGroup(){
  if(!group.value?.isOwner||!isOpen.value||busy.value)return;
  busy.value=true;
  try{group.value=await customer.request<Group>("/commerce/group-orders/"+group.value.id+"/extend","POST",{minutes:30});}
  catch{failure.value="Không thể gia hạn nhóm.";}
  finally{busy.value=false;}
}
async function copyInvite(){
  try{await navigator.clipboard.writeText(window.location.origin+"/group-order/"+code.value);actions.showToast("Đã sao chép link mời nhóm","success");}
  catch{failure.value="Không sao chép được link. Hãy sao chép địa chỉ trên thanh trình duyệt.";}
}
async function previewQuote(){
  if(!group.value||!group.value.isOwner||group.value.status!=="LOCKED")return;
  busy.value=true;failure.value="";quote.value=null;
  try{quote.value=await customer.request<Quote>("/commerce/group-orders/"+group.value.id+"/quote","POST",{code:voucher.value.trim()||undefined});}
  catch{failure.value="Chưa xác nhận được giá hoặc tồn kho. Kiểm tra sản phẩm trong nhóm.";}
  finally{busy.value=false;}
}
async function checkout(){
  if(!group.value?.isOwner||group.value.status!=="LOCKED"||!quote.value||busy.value)return;
  if(!delivery.value.recipient.trim()||delivery.value.recipient.trim().length>200||!/^\+?[0-9\s.-]{8,16}$/.test(delivery.value.phone.trim())||!delivery.value.address.trim()||delivery.value.address.trim().length>500){failure.value="Kiểm tra lại người nhận, số điện thoại (8–16 ký tự) và địa chỉ giao hàng.";return;}
  busy.value=true;failure.value="";
  try{
    const order=await customer.request<customer.ServerOrder>("/commerce/group-orders/"+group.value.id+"/checkout","POST",{key:createId(),recipient:delivery.value.recipient.trim(),phone:delivery.value.phone.trim(),address:delivery.value.address.trim(),payment:"cod",code:voucher.value.trim()||undefined,expectedTotal:quote.value.total});
    actions.showToast("Đã đặt đơn nhóm "+order.id,"success");
    await router.push({name:"orders",query:{order:order.id,created:"1"}});
  }catch{failure.value="Đơn nhóm chưa được tạo. Giá, tồn kho hoặc mã ưu đãi có thể đã thay đổi. Hãy kiểm tra lại.";}
  finally{busy.value=false;}
}
onMounted(()=>{void loadProducts();void loadGroup();ticker=window.setInterval(()=>{now.value=Date.now();},1000);poller=window.setInterval(()=>{if(!busy.value)void loadGroup();},10000);});
onUnmounted(()=>{if(ticker)clearInterval(ticker);if(poller)clearInterval(poller);});
</script>

<template>
  <main class="commerce-view active purchase-page group-order-page">
    <div class="container">
      <header class="group-order-heading">
        <RouterLink to="/cart" class="purchase-text-link"><ArrowLeft :size="17"/> Quay lại giỏ hàng</RouterLink>
        <span class="group-order-kicker"><UsersRound :size="16"/> DOP MART · ĐẶT NHÓM</span>
        <h1>{{ group?.name || "Đơn hàng nhóm" }}</h1>
        <p>Cùng chọn món trong một nhóm. Chủ nhóm là người chốt và thanh toán toàn bộ đơn.</p>
      </header>
      <section v-if="loading" class="purchase-panel group-order-panel">Đang tải thông tin nhóm…</section>
      <section v-else-if="failure&&!group" class="purchase-panel group-order-panel" role="alert">{{ failure }} <button class="purchase-btn purchase-btn-outline" @click="loadGroup">Thử lại</button></section>
      <template v-else-if="group">
        <section class="purchase-panel group-order-status">
          <div><span class="group-order-state" :data-status="group.status">{{ statusLabel }}</span><p><Clock3 :size="16"/> {{ group.status==="OPEN" ? "Còn thời gian tham gia" : "Thời hạn nhóm" }}: <strong>{{ group.status==="OPEN" ? remainingLabel : new Date(group.expiresAt).toLocaleString("vi-VN") }}</strong></p></div>
          <div class="group-order-actions">
            <button class="purchase-btn purchase-btn-outline" @click="copyInvite"><Copy :size="16"/> Sao chép link mời</button>
            <button v-if="group.isOwner&&isOpen" class="purchase-btn purchase-btn-outline" :disabled="busy" @click="extendGroup">Gia hạn 30 phút</button>
            <button v-if="group.isOwner&&isOpen" class="purchase-btn purchase-btn-primary" :disabled="busy||!group.items?.length" @click="closeGroup"><LockKeyhole :size="16"/> Chốt nhóm</button>
          </div>
        </section>
        <section v-if="!group.isMember" class="purchase-panel group-order-join">
          <h2>{{ group.owner?.name || "Chủ nhóm" }} mời bạn tham gia</h2>
          <p>Tham gia để chọn sản phẩm. Bạn chỉ chỉnh sửa được phần sản phẩm của mình.</p>
          <button class="purchase-btn purchase-btn-primary" :disabled="busy||group.status!=='OPEN'" @click="joinGroup">Tham gia nhóm</button>
        </section>
        <template v-else>
          <section class="purchase-panel group-order-panel" v-if="isOpen">
            <div class="purchase-panel-heading"><h2><Plus :size="19"/> Thêm sản phẩm của bạn</h2><p>Nhóm sẽ khóa khi chủ nhóm chốt hoặc hết thời hạn.</p></div>
            <div class="group-order-add-row">
              <select v-model="selectedProduct" class="checkout-select"><option value="">Chọn sản phẩm</option><option v-for="p in eligibleProducts" :key="p.id" :value="p.id">{{ p.name }} · {{ formatMoney(p.price) }}</option></select>
              <button class="purchase-btn purchase-btn-primary" :disabled="busy||!selectedProduct" @click="addSelected"><Plus :size="17"/> Thêm món</button>
            </div>
          </section>
          <section class="purchase-panel group-order-panel">
            <div class="purchase-panel-heading"><h2><UsersRound :size="20"/> Thành viên và sản phẩm</h2><p>{{ group.members?.length||0 }} thành viên · {{ groupQuantity }} sản phẩm</p></div>
            <div v-for="member in group.members" :key="member.id" class="group-order-member">
              <div class="group-order-member-head"><strong>{{ member.customer.name }} <span v-if="member.customerId===group.ownerId">(Chủ nhóm)</span></strong><small>{{ formatMoney(member.items.reduce((sum,i)=>sum+i.quantity*i.product.price,0)) }}</small></div>
              <div v-if="member.items.length" class="group-order-lines">
                <div v-for="item in member.items" :key="item.id" class="group-order-line">
                  <span>{{ item.product.name }} <small>× {{ item.quantity }}</small></span>
                  <div><strong>{{ formatMoney(item.quantity*item.product.price) }}</strong><template v-if="group.status==='OPEN'&&member.customerId===customerId"><button @click="setQuantity(item.productId,item.quantity-1)" :disabled="busy">−</button><button @click="setQuantity(item.productId,item.quantity+1)" :disabled="busy">+</button></template></div>
                </div>
              </div>
              <p v-else class="purchase-note">Chưa chọn sản phẩm.</p>
            </div>
            <div class="group-order-total"><span>Tổng đơn nhóm</span><strong>{{ formatMoney(groupTotal) }}</strong></div>
          </section>
          <section v-if="group.isOwner&&group.status==='LOCKED'" class="purchase-panel group-order-panel">
            <div class="purchase-panel-heading"><h2><ShoppingBag :size="20"/> Xác nhận và thanh toán</h2><p>Chủ nhóm kiểm tra tổng tiền, nhập thông tin giao hàng và đặt một đơn duy nhất.</p></div>
            <div class="group-order-checkout">
              <label>Mã ưu đãi<input v-model="voucher" @input="quote=null" class="checkout-input" maxlength="50" placeholder="Không bắt buộc"/></label>
              <button class="purchase-btn purchase-btn-outline" :disabled="busy" @click="previewQuote">Kiểm tra tổng tiền</button>
              <div v-if="quote" class="group-order-total"><span>Tổng thanh toán (COD)</span><strong>{{ formatMoney(quote.total) }}</strong></div>
              <label>Người nhận<input v-model="delivery.recipient" class="checkout-input" maxlength="200"/></label>
              <label>Số điện thoại<input v-model="delivery.phone" class="checkout-input" maxlength="30" inputmode="tel"/></label>
              <label>Địa chỉ giao hàng<textarea v-model="delivery.address" class="checkout-input" rows="3" maxlength="500"></textarea></label>
              <button class="purchase-btn purchase-btn-primary" :disabled="busy||!quote" @click="checkout"><Check :size="17"/> Xác nhận đặt và thanh toán toàn bộ</button>
            </div>
          </section>
          <section v-if="group.status==='ORDERED'" class="purchase-panel group-order-panel" role="status"><h2>Đơn nhóm đã được đặt thành công</h2><p>Mã đơn: {{ group.orderId }}</p><RouterLink to="/orders" class="purchase-text-link">Xem đơn hàng</RouterLink></section>
          <section v-if="group.status==='EXPIRED'" class="purchase-panel group-order-panel"><h2>Nhóm đã hết thời gian</h2><p>Nhóm đã tự khóa, không tự động tạo đơn. Liên hệ chủ nhóm để tạo phiên mới.</p></section>
        </template>
      </template>
      <p v-if="failure&&group" class="checkout25-error" role="alert">{{ failure }}</p>
    </div>
  </main>
</template>

<style scoped>
.group-order-page{padding-bottom:48px}.group-order-heading{padding:24px 0 18px}.group-order-heading h1{margin:14px 0 6px;font-size:clamp(26px,4vw,36px);font-weight:850;color:var(--ink,#20242b)}.group-order-heading p{margin:0;color:var(--muted,#687080)}.group-order-kicker{display:flex;align-items:center;gap:7px;margin-top:18px;color:var(--brand,#e94343);font-size:12px;font-weight:800;letter-spacing:.08em}.group-order-panel,.group-order-status,.group-order-join{padding:20px;margin-bottom:14px}.group-order-status{display:flex;justify-content:space-between;align-items:center;gap:16px}.group-order-state{display:inline-flex;padding:6px 10px;border-radius:999px;background:#edf5ef;color:#267343;font-size:12px;font-weight:800}.group-order-state[data-status="LOCKED"]{background:#fff4df;color:#98620b}.group-order-state[data-status="ORDERED"]{background:#e9f2ff;color:#245da7}.group-order-state[data-status="EXPIRED"]{background:#f1f1f1;color:#777}.group-order-status p{display:flex;align-items:center;gap:7px;margin:8px 0 0;color:var(--muted,#687080)}.group-order-actions{display:flex;flex-wrap:wrap;gap:8px}.group-order-add-row{display:flex;gap:10px}.group-order-add-row select{flex:1;min-width:0}.group-order-member{padding:14px 0;border-top:1px solid var(--line,#e8e8e8)}.group-order-member-head,.group-order-line,.group-order-total{display:flex;justify-content:space-between;align-items:center;gap:12px}.group-order-member-head strong span{font-size:12px;color:var(--muted,#687080);font-weight:500}.group-order-member-head small{font-weight:800}.group-order-lines{margin-top:8px}.group-order-line{padding:7px 0;color:var(--muted,#687080)}.group-order-line>div{display:flex;align-items:center;gap:8px}.group-order-line button{width:28px;height:28px;border:1px solid var(--line,#ddd);border-radius:8px;background:transparent}.group-order-total{padding-top:14px;margin-top:12px;border-top:1px solid var(--line,#ddd);font-weight:800}.group-order-total strong{font-size:20px;color:var(--brand,#d93636)}.group-order-checkout{display:grid;gap:12px}.group-order-checkout label{display:grid;gap:6px;font-size:13px;font-weight:700}.group-order-checkout .purchase-btn{justify-self:start}@media(max-width:640px){.group-order-status{align-items:flex-start;flex-direction:column}.group-order-actions{width:100%}.group-order-actions button{flex:1}.group-order-add-row{flex-direction:column}.group-order-add-row button{width:100%}.group-order-panel,.group-order-status,.group-order-join{padding:15px}}
</style>
