<script setup lang="ts">
import { computed, ref, watch, onMounted, nextTick } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { Package, Search, ChevronDown, ChevronLeft, ChevronRight, ShoppingCart, ArrowRight, Check, Truck, AlertCircle, CheckCircle2, RefreshCw } from '@lucide/vue';
import { orderState, loadOrders, ordersLoading, ordersError, type Order } from '../stores/orders';
import { products, loading as catalogLoading, loadProducts, error as catalogError, normalizeSearch } from '../stores/catalog';
import { commerce } from '../stores/commerce';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { actions } from '../runtime/storefront';
import { formatMoney } from '../utils/formatMoney';
import { orderStatuses, matchesOrderStatus, planRebuy, orderStatusMessage } from '../utils/customerOrders';
import { busy, remote } from '../services/customer';
import CustomerNav from '../components/common/CustomerNav.vue';
import OrderTracking from '../components/common/OrderTracking.vue';
const tabs=[['all','Tất cả'],['active','Đang xử lý'],...orderStatuses];
const route=useRoute();
const initialStatus=()=>typeof route.query.status==='string'&&tabs.some(([key])=>key===route.query.status)?route.query.status:'all';
const status=ref(initialStatus()),search=ref(typeof route.query.order==='string'?route.query.order:''), sort=ref('new'),page=ref(1),expanded=ref(typeof route.query.order==='string'?route.query.order:''),rebuying=ref(''),rebuyMessage=ref('');
const product=(id:string)=>products.find(p=>p.id===id);
const filtered=computed(()=>orderState.orders.filter(o=>matchesOrderStatus(o.statusKey,status.value)&&normalizeSearch([o.id,...o.items.map(i=>product(i.id)?.name??'')].join(' ')).includes(normalizeSearch(search.value.trim()))).sort((a,b)=>sort.value==='old'?a.isoDate.localeCompare(b.isoDate):b.isoDate.localeCompare(a.isoDate)));
const justCreated=computed(()=>route.query.created==='1'&&typeof route.query.order==='string'?orderState.orders.find(o=>o.id===route.query.order):undefined);
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/5)));
const items=computed(()=>filtered.value.slice((page.value-1)*5,page.value*5));
watch([status,search,sort],()=>{page.value=1;expanded.value='';});
watch(()=>route.fullPath,async()=>{status.value=initialStatus();search.value=typeof route.query.order==='string'?route.query.order:'';page.value=1;await nextTick();expanded.value=typeof route.query.order==='string'?route.query.order:'';});
watch(pages,n=>page.value=Math.min(page.value,n));
const count=(key:string)=>orderState.orders.filter(o=>matchesOrderStatus(o.statusKey,key)).length;
const quantity=(o:Order)=>o.items.reduce((sum,i)=>sum+i.qty,0);
const delivery=(o:Order)=>[o.delivery?.name,o.delivery?.phone,o.delivery?.street].filter(v=>typeof v==='string'&&v.trim()).join(' · ');
async function rebuy(o:Order){
  if(rebuying.value||busy.value)return;
  rebuying.value=o.id;rebuyMessage.value='';
  try{
    const plan=planRebuy(o.items,products,commerce.cart);
    let added=0,requested=0;
    for(const row of plan){
      requested+=row.requested;
      if(row.quantity>0 && await actions.addToCart(row.id,row.quantity))added+=row.quantity;
    }
    if(added){actions.showToast(added===requested?'Đã thêm đơn cũ vào giỏ hàng':`Đã thêm ${added}/${requested} sản phẩm. Một số món không đủ tồn kho.`);actions.switchView('cart');}
    else rebuyMessage.value='Không thể thêm sản phẩm từ đơn này. Có thể sản phẩm đã hết hàng hoặc đạt giới hạn giỏ hàng.';
  }finally{rebuying.value='';}
}
onMounted(()=>{void loadOrders();if(!products.length&&!catalogLoading.value)void loadProducts();});
</script>
<template>
  <main id="orders-view" class="account-view active customer26 purchase-page">
    <div class="container">
      <nav class="customer26-breadcrumb" aria-label="Đường dẫn"><RouterLink to="/">Trang chủ</RouterLink><ChevronRight :size="14"/><RouterLink to="/account">Tài khoản</RouterLink><ChevronRight :size="14"/><span>Đơn hàng</span></nav>
      <div class="purchase-heading"><div><p class="purchase-kicker">DOP MART · ĐƠN HÀNG</p><h1>Đơn hàng của tôi</h1><p>Theo dõi tiến độ, xem chi tiết và mua lại món quen thuộc.</p></div><RouterLink to="/products" class="purchase-btn purchase-btn-primary">Mua sắm <ArrowRight :size="17"/></RouterLink></div>
      <section v-if="justCreated" class="purchase-panel order210-confirmation" aria-label="Xác nhận đơn hàng"><CheckCircle2 :size="42" aria-hidden="true"/><div><p class="purchase-kicker">HOÀN TẤT ĐẶT HÀNG</p><h2>Cảm ơn bạn đã mua sắm!</h2><p>Đơn #{{justCreated.id}} · {{justCreated.status}} · {{formatMoney(justCreated.total)}}</p></div><RouterLink to="/products" class="purchase-btn purchase-btn-outline">Tiếp tục khám phá <ArrowRight :size="16"/></RouterLink></section>
      <div class="customer26-layout">
        <CustomerNav current="orders"/>
        <div class="customer26-content">
          <section class="purchase-panel customer26-orders-filter">
            <div class="customer26-filters" aria-label="Lọc trạng thái đơn"><button v-for="[key,label] in tabs" :key="key" type="button" :aria-pressed="status===key" @click="status=key">{{label}} <span>{{count(key)}}</span></button></div>
            <div class="customer26-search-row"><label class="customer26-search"><Search :size="18"/><input v-model="search" aria-label="Tìm theo mã đơn hoặc sản phẩm" placeholder="Tìm mã đơn, tên sản phẩm..."/></label><select v-model="sort" class="checkout-input" aria-label="Sắp xếp đơn hàng"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select></div>
            <div class="customer212-order-filter-bottom"><p class="customer26-muted" aria-live="polite">{{filtered.length}} đơn hàng</p><button v-if="remote" class="purchase-text-link" :disabled="ordersLoading" @click="loadOrders"><RefreshCw :size="16"/> Làm mới trạng thái</button></div>
          </section>
          <div v-if="ordersLoading" class="purchase-panel commerce27-order-skeleton" aria-busy="true"><span class="commerce27-sr-only" role="status">Đang tải đơn hàng…</span><span class="commerce27-placeholder"></span><span class="commerce27-placeholder"></span><span class="commerce27-placeholder"></span></div>
          <div v-else-if="ordersError" class="purchase-panel purchase-empty"><AlertCircle :size="35"/><p>{{ordersError}}</p><button class="purchase-btn purchase-btn-outline" @click="loadOrders">Thử lại</button></div>
          <div v-else-if="!items.length" class="purchase-panel purchase-empty"><Package :size="45"/><h2>{{orderState.orders.length?'Không tìm thấy đơn hàng':'Bạn chưa có đơn hàng'}}</h2><p>{{orderState.orders.length?'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.':'Thêm món ngon vào giỏ để bắt đầu.'}}</p><button v-if="orderState.orders.length" class="purchase-btn purchase-btn-outline" @click="status='all';search=''">Xóa bộ lọc</button><RouterLink v-else to="/products" class="purchase-btn purchase-btn-primary">Khám phá cửa hàng</RouterLink></div>
          <template v-else>
            <p v-if="rebuyMessage" class="customer26-error" role="alert">{{rebuyMessage}}</p>
            <p v-if="catalogError" class="purchase-note">Chưa tải được danh mục. <button class="purchase-text-link" @click="loadProducts">Tải lại sản phẩm</button></p>
            <article v-for="o in items" :key="o.id" class="purchase-panel customer26-order">
              <div class="customer26-order-head"><div><p class="customer26-muted">{{o.dateLabel}}</p><h2>#{{o.id}}</h2></div><span class="customer26-status" :data-status="o.statusKey">{{o.status}}</span></div>
              <p class="customer212-order-status-note">{{orderStatusMessage(o.statusKey)}}</p>
              <div class="customer26-order-products">
                <component v-for="it in o.items.slice(0,3)" :key="it.id" :is="product(it.id)?RouterLink:'div'" :to="product(it.id)?{name:'pdp',query:{id:it.id}}:undefined" class="customer26-order-product" :aria-label="product(it.id)?.name||'Sản phẩm không còn bán'"><ProductArtworkImage :product="product(it.id)"/><div><strong>{{product(it.id)?.name||'Sản phẩm không còn bán'}}</strong><small>Số lượng: {{it.qty}}</small></div></component>
                <span v-if="o.items.length>3" class="customer26-muted">+{{o.items.length-3}} loại sản phẩm khác</span>
              </div>
              <div class="customer26-order-footer"><div><small>{{quantity(o)}} sản phẩm · Tổng thanh toán</small><strong>{{formatMoney(o.total)}}</strong></div><div class="customer26-order-actions"><button type="button" class="purchase-btn purchase-btn-outline" :aria-expanded="expanded===o.id" @click="expanded=expanded===o.id?'':o.id">Chi tiết <ChevronDown :size="16"/></button><button class="purchase-btn purchase-btn-primary" type="button" :disabled="!!rebuying||busy||catalogLoading||!!catalogError" @click="rebuy(o)"><ShoppingCart :size="17"/>{{rebuying===o.id?'Đang thêm…':'Mua lại'}}</button></div></div>
              <div v-if="expanded===o.id" class="customer26-order-detail">
                <h3>Trạng thái đơn hàng</h3><OrderTracking :status="o.statusKey"/>
                <p v-if="o.statusNote" class="customer26-muted">{{o.statusNote}}</p>
                <h3>Danh sách sản phẩm</h3><div v-for="it in o.items" :key="it.id" class="customer26-detail-line"><span>{{product(it.id)?.name||'Sản phẩm không còn bán'}} × {{it.qty}}</span><strong v-if="it.unitPrice!=null">{{formatMoney(it.unitPrice*it.qty)}}</strong></div>
                <template v-if="o.subtotal!=null"><h3>Chi phí đơn hàng</h3><div class="customer26-detail-line"><span>Tạm tính</span><strong>{{formatMoney(o.subtotal)}}</strong></div><div v-if="o.shippingFee!=null" class="customer26-detail-line"><span>Phí giao hàng</span><strong>{{formatMoney(o.shippingFee)}}</strong></div><div v-if="o.discount" class="customer26-detail-line"><span>Ưu đãi</span><strong>−{{formatMoney(o.discount)}}</strong></div></template>
                <div class="customer26-detail-line customer212-total"><span>Tổng thanh toán</span><strong>{{formatMoney(o.total)}}</strong></div>
                <div v-if="delivery(o)" class="purchase-note"><Truck :size="18"/> {{delivery(o)}}</div>
                <p v-if="o.payment" class="customer26-muted">Thanh toán: {{o.payment==='cod'?'Khi nhận hàng (COD)':o.payment}}</p>
              </div>
            </article>
            <nav v-if="pages>1" class="customer26-pagination" aria-label="Phân trang đơn hàng"><button class="purchase-btn purchase-btn-outline" :disabled="page===1" aria-label="Trang trước" @click="page--"><ChevronLeft :size="18"/></button><span>Trang {{page}} / {{pages}}</span><button class="purchase-btn purchase-btn-outline" :disabled="page===pages" aria-label="Trang sau" @click="page++"><ChevronRight :size="18"/></button></nav>
          </template>
        </div>
      </div>
    </div>
  </main>
</template>
