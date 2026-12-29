<script setup lang="ts">
import V1ConfirmationDialog from '../components/common/V1ConfirmationDialog.vue';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import DopSelect from "../components/common/DopSelect.vue";
import DopSearchField from "../components/common/DopSearchField.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopFormField from "../components/common/DopFormField.vue";
import { useFieldValidation } from "../composables/useFieldValidation";
import { useVoucherCardAction } from "../composables/useVoucherCardAction";
import * as customer from "../services/customer";
import AccountAuthMethods from "../components/common/AccountAuthMethods.vue";
import {
  clearRemoteCart,
  actions,
  reloadRemoteWishlist,
  wishlistSnapshotRevision,
} from "../runtime/storefront";
import { computed, ref, reactive, watch, onMounted, onUnmounted, nextTick } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  ArrowRight,
  ChevronRight,
  Package,
  Heart,
  MapPin,
  UserRound,
  LogOut,
  ShoppingBag,
  Plus,
  Banknote,
  Bell,
  Search,
  SlidersHorizontal,
  ArrowDownUp,
  Check,
  Ticket,
  Store,
  RefreshCw,
} from "@lucide/vue";
import { auth, showNotificationPreferences } from "../stores/auth";
import {
  orderState,
  loadOrders, serverPaged, orderCounts, rebuySummary, rebuySummaryError,
  ordersLoading,
  ordersError,
} from "../stores/orders";
import { commerce } from "../stores/commerce";
import {
  products,
  loading as catalogLoading,
  initialLoading,
  hasCatalogSnapshot,
  error as catalogError,
  loadProducts,
  normalizeSearch,
} from "../stores/catalog";
import { validateDelivery } from "../utils/checkoutValidation";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import { nonCancelledSellerTotal } from "../utils/v1SellerDisplay";
import type { Address } from "../types";
import ProductGrid from "../components/ProductGrid.vue";
import { discovery, clearViewed, clearDiscovery } from "../stores/discovery";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import CustomerNav from "../components/common/CustomerNav.vue";
import NotificationPreferences from "../components/common/NotificationPreferences.vue";
import NotificationInbox from "../components/common/NotificationInbox.vue";
import ProductCard from "../components/ProductCard.vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import OrderTracking from "../components/common/OrderTracking.vue";
import { accountRebuyCards, accountRebuyCardsFromSummary, isActiveOrder, compactOrderDate, compactOrderReference } from "../utils/customerOrders";
import {
  filterWishProducts,
  planWishlistSelection,
  wishlistDefaultUnit,
  wishlistDisplay,
  type WishlistFilter,
} from "../utils/wishlistSelection";
import { dealsState, loadSavedVouchers, removeSavedVoucher, voucherIssue, walletCodes, partnerWalletCodes, partnerVoucherIssue, removePartnerVoucher, loadPartnerVouchers, type PartnerOffer } from "../stores/deals";
import { chooseCheckoutVoucher, chooseCheckoutPartnerVoucher, checkoutDraft } from "../stores/checkoutDraft";
import { groupSnapshotLines } from "../stores/groupShopping";
import { useBrowseBasket } from "../composables/useBrowseBasket";
const v2NotificationInbox = __STOREFRONT_DESIGN__ !== "v1";
const router = useRouter();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const showPrepaidCards = __STOREFRONT_DESIGN__ !== "v2";
const isSignedIn = computed(() => customer.connected.value);
import { contentArtwork, recordedUnitArtwork } from "../utils/productArtwork";
const titles: Record<string, string> = {
  overview: "Tài khoản của tôi",
  wishlist: "Sản phẩm yêu thích",
  vouchers: "Ưu đãi đã lưu",
  addresses: "Sổ địa chỉ",
  profile: "Thông tin cá nhân",
  payments: "Phương thức thanh toán",
  notifications: "Thông báo",
};
const tab = computed(() =>
  Object.prototype.hasOwnProperty.call(titles, auth.tab) &&
  (auth.tab !== "notifications" || showNotificationPreferences.value) ? auth.tab : "overview",
);
const v2AccountSubpage = computed(() => v2 && tab.value !== "overview" && tab.value !== "notifications");
const v2AccountDescriptions: Record<string, string> = {
  profile: "Cập nhật thông tin liên hệ dùng khi nhận món.",
  addresses: "Lưu nơi bạn thường nhận món để lần sau chọn nhanh.",
  wishlist: "Gom các món bạn muốn nhớ cho lần sau.",
  vouchers: "Xem lại những mã bạn đã lưu để dùng khi đặt món.",
  payments: "Xem cách thanh toán cho đơn hàng tại DOP Mart.",
};
const wishes = computed(() =>
  products.filter((p) => commerce.wishlist.includes(p.id)).map(wishlistDisplay),
);
const search = ref(""),
  sort = ref("saved"),
  wishFilter = ref<WishlistFilter>("all");
const wishFilters: [WishlistFilter, string][] = [
  ["all", "Tất cả"],
  ["available", "Có thể mua"],
  ["sale", "Đang giảm giá"],
];
const wishSortOptions = [
  { value: "saved", label: "Mới lưu" },
  { value: "price-asc", label: "Giá tăng" },
  { value: "price-desc", label: "Giá giảm" },
];
function setWishFilter(value: string | number) {
  const option = wishFilters.find(([key]) => key === value);
  if (option) wishFilter.value = option[0];
}
const selecting = ref(false),
  selectedIds = ref<string[]>([]),
  bulkBusy = ref(false),
  bulkMessage = ref(""),
  bulkBasketCode = ref(""),
  wishLoading = ref(false),
  wishError = ref("");
const { lines: basketLines, forGroup, blocked: groupBasketBlocked, add: addToBasket, target: basketTarget } = useBrowseBasket();
const selectedPlan = computed(() =>
  planWishlistSelection(selectedIds.value, wishes.value, basketLines.value),
);
const eligible = (id: string) =>
  planWishlistSelection([id], wishes.value, basketLines.value).eligible.length > 0;
function selectWish(id: string, checked: boolean) {
  if (checked && eligible(id)) {
    selectedIds.value = [...new Set([...selectedIds.value, id])];
  } else selectedIds.value = selectedIds.value.filter((i) => i !== id);
}
function stopSelecting() {
  selecting.value = false;
  selectedIds.value = [];
  bulkMessage.value = "";
}
watch(wishes, (rows) => {
  selectedIds.value = selectedIds.value.filter((id) =>
    rows.some((p) => p.id === id),
  );
});
if(!v2)watch(wishlistSnapshotRevision,()=>{wishError.value="";});
async function refreshWishes() {
  if (wishLoading.value) return;
  wishLoading.value = true;
  wishError.value = "";
  try {
    await reloadRemoteWishlist();
  } catch {
    wishError.value = "Chưa tải được danh sách đã lưu.";
  } finally {
    wishLoading.value = false;
  }
}
async function addSelected() {
  if (
    bulkBusy.value ||
    customer.busy.value ||
    groupBasketBlocked.value ||
    !selectedPlan.value.eligible.length
  )
    return;
  const ids = [...selectedIds.value];
  const plan = selectedPlan.value;
  // A batch must have one destination: never fall through to a personal cart
  // if the group is closed or the user switches modes while a request is in flight.
  const target = basketTarget.value;
  const destination = target ? "giỏ nhóm" : "giỏ cá nhân";
  bulkBasketCode.value = target;
  bulkBusy.value = true;
  bulkMessage.value = "";
  const added: string[] = [];
  try {
    for (const p of plan.eligible) {
      if (!customer.connected.value || basketTarget.value !== target || groupBasketBlocked.value) break;
      if (await addToBasket(p.id, 1, wishlistDefaultUnit(p)?.id, target)) added.push(p.id);
    }
    selectedIds.value = ids.filter((id) => !added.includes(id));
    bulkMessage.value = added.length === ids.length
      ? `Đã thêm ${added.length} món vào ${destination}.`
      : `Đã thêm ${added.length}/${ids.length} món vào ${destination}. Kiểm tra trạng thái giỏ hoặc tồn kho.`;
  } finally {
    bulkBusy.value = false;
  }
}
const v1Wallet=__STOREFRONT_DESIGN__ === 'v1';
const issuerWallet=__STOREFRONT_DESIGN__ !== 'v2';
const walletTab=ref<'available'|'used'|'expired'>('available');
const walletIssuer=ref<'all'|'dop'|'partner'>('all');
const walletDates=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const visibleWalletCodes=computed(()=>v1Wallet?(walletIssuer.value==='partner'?[]:walletCodes.value[walletTab.value]):issuerWallet?Object.values(walletCodes.value).flat():dealsState.saved);
const visiblePartnerCodes=computed(()=>v1Wallet?(walletIssuer.value==='dop'?[]:partnerWalletCodes.value[walletTab.value]):issuerWallet?Object.values(partnerWalletCodes.value).flat():[]);
const walletCount=(tab:'available'|'used'|'expired')=>
  (walletIssuer.value!=='partner'?walletCodes.value[tab].length:0)+(walletIssuer.value!=='dop'?partnerWalletCodes.value[tab].length:0);
const walletSourceUnknown=computed(()=>issuerWallet&&(
  (walletIssuer.value!=='partner'&&!!dealsState.walletError)||
  (walletIssuer.value!=='dop'&&!!dealsState.partnerError)));
const walletSourceLoading=computed(()=>dealsState.walletLoading||
  (issuerWallet&&walletIssuer.value!=='dop'&&dealsState.partnerLoading));
const walletRows=computed(()=>[
  ...visibleWalletCodes.value.map(code=>({key:'dop:'+code,code,issuer:'DOP Mart',partner:null as PartnerOffer|null,offer:dealsState.offers.get(code),issue:voucherIssue(code),saved:dealsState.saved.includes(code)})),
  ...visiblePartnerCodes.value.map(p=>({key:'partner:'+p.id,code:p.code,issuer:p.issuerName,partner:p as PartnerOffer|null,offer:p,issue:partnerVoucherIssue(p),saved:!!p.saved})),
]);
type WalletRow=(typeof walletRows.value)[number];
const { checking: choosingWallet, problem: walletChoiceProblem, check: checkWalletChoice, use: useWalletChoice }=useVoucherCardAction();
const walletTarget=(row:WalletRow)=>({code:row.code,id:row.partner?.id});
const changingWallet=ref('');
const checkingWalletRemoval=ref(false);
const removalProblems=reactive<Record<string,{message:string;uncertain:boolean}>>({});
const walletBlocked=computed(()=>!!changingWallet.value||!!choosingWallet.value||dealsState.walletBusy||walletSourceLoading.value);
watch(customer.connected,()=>{
  changingWallet.value='';checkingWalletRemoval.value=false;
  for(const key of Object.keys(removalProblems))delete removalProblems[key];
},{flush:'sync'});
function confirmedWalletRemoval(row:WalletRow){
  // Match the exact issuer, not a same-named voucher in another store.
  if(row.partner){
    if(checkoutDraft.sellerVouchers?.[row.partner.partnerStoreId]===row.code)
      chooseCheckoutPartnerVoucher(row.partner.partnerStoreId,null);
  }else if(checkoutDraft.voucher===row.code)chooseCheckoutVoucher(null);
  delete removalProblems[row.key];
  actions.showToast('Đã bỏ lưu '+row.code+' · '+row.issuer);
}
async function changeWalletRow(row:WalletRow){
  if(walletBlocked.value||!customer.connected.value||!row.saved)return;
  const revision=customer.sessionRevision(),key=row.key;
  changingWallet.value=key;
  const uncertain=removalProblems[key]?.uncertain;
  checkingWalletRemoval.value=!!uncertain;
  try{
    if(uncertain){
      // Recover by reading; a lost response must not cause an automatic DELETE.
      const ok=row.partner?await loadPartnerVouchers(true):await loadSavedVouchers();
      if(revision!==customer.sessionRevision())return;
      if(!ok){
        removalProblems[key]={message:'Chưa kiểm tra được mã đã lưu. Thử lại khi có kết nối.',uncertain:true};
        return;
      }
      const saved=row.partner?dealsState.partnerOffers.some(p=>p.id===row.partner?.id&&p.saved):dealsState.saved.includes(row.code);
      if(!saved)confirmedWalletRemoval(row);
      else delete removalProblems[key];
      return;
    }
    delete removalProblems[key];
    const ok=row.partner?await removePartnerVoucher(row.partner.id):await removeSavedVoucher(row.code);
    if(revision!==customer.sessionRevision())return;
    if(ok)confirmedWalletRemoval(row);
    else removalProblems[key]={message:dealsState.mutationUncertain?'Chưa xác nhận được việc bỏ lưu. Kiểm tra lại.':dealsState.mutationError||'Chưa bỏ lưu được mã. Vui lòng thử lại.',uncertain:dealsState.mutationUncertain};
  }finally{
    if(revision===customer.sessionRevision()&&changingWallet.value===key){
      changingWallet.value='';checkingWalletRemoval.value=false;
    }
  }
}
async function chooseWalletRow(row:WalletRow){
  if(walletBlocked.value||removalProblems[row.key]?.uncertain||!row.saved||row.issue)return;
  const target=walletTarget(row);
  if(walletChoiceProblem(target)?.uncertain)await checkWalletChoice(target);
  else await useWalletChoice(target);
}
function walletBenefit(row:(typeof walletRows.value)[number]){
  const p=row.offer;
  if(!p||p.value==null)return row.partner?.lastDiscount?'Đã giảm '+formatMoney(row.partner.lastDiscount):'Chưa có thông tin mức giảm';
  return 'Giảm '+(p.kind==='percent'?p.value+'%':p.kind==='shipping'?'phí giao tối đa '+formatMoney(p.value):formatMoney(p.value))+(p.minimum==null?' · Chưa có thông tin điều kiện':p.minimum?' · món nguyên giá từ '+formatMoney(p.minimum):' · món lẻ nguyên giá');
}
async function removePartnerOffer(p:PartnerOffer){
  if(!await removePartnerVoucher(p.id)){actions.showToast(dealsState.mutationError||'Chưa bỏ lưu được mã.','error');return;}
  if(checkoutDraft.sellerVouchers?.[p.partnerStoreId]===p.code)chooseCheckoutPartnerVoucher(p.partnerStoreId,null);
  actions.showToast('Đã bỏ lưu '+p.code+' · '+p.issuerName);
}
function choosePartnerOffer(p:PartnerOffer){
  if(partnerVoucherIssue(p))return;
  chooseCheckoutPartnerVoucher(p.partnerStoreId,p.code);
  const represented=commerce.cart.some(line=>products.find(prod=>prod.id===line.productId)?.partnerStoreId===p.partnerStoreId);
  void router.push(represented?'/cart':{name:'partner-market',query:{shop:p.partnerStoreId}});
}
watch(()=>[router.currentRoute.value.query.partnerVoucher,dealsState.partnerLoading||dealsState.walletLoading] as const,async ([raw,loading])=>{
  if(!issuerWallet||loading||typeof raw!=='string')return;
  const target=dealsState.partnerOffers.find(p=>p.id===raw&&p.saved);
  if(!target)return;
  walletIssuer.value='partner';
  const found=(['available','used','expired'] as const).find(key=>partnerWalletCodes.value[key].some(p=>p.id===raw));
  if(found)walletTab.value=found;
  await nextTick();
  const card=document.getElementById('partner-voucher-'+raw);
  card?.focus({preventScroll:true});
  card?.scrollIntoView({block:'center'});
},{immediate:true});
const walletTabs=[{key:'available',label:'Khả dụng'},{key:'used',label:'Đã dùng'},{key:'expired',label:'Hết hiệu lực'}] as const;
async function removeVoucher(code: string) {
  if (!(await removeSavedVoucher(code))) {
    actions.showToast("Chưa bỏ lưu được mã. Vui lòng thử lại.", "error");
    return;
  }
  if (checkoutDraft.voucher === code) chooseCheckoutVoucher(null);
  actions.showToast("Đã bỏ lưu mã " + code);
}
function chooseVoucher(code: string) {
  if (voucherIssue(code)) return;
  chooseCheckoutVoucher(code);
  void router.push("/cart");
}

const filteredWishes = computed(() => {
  const rows = filterWishProducts(
    wishes.value,
    wishFilter.value,
    basketLines.value,
  ).filter((p) =>
    normalizeSearch(p.name + " " + p.brand).includes(
      normalizeSearch(search.value.trim()),
    ),
  );
  return sort.value === "price-asc"
    ? rows.sort((a, b) => a.price - b.price)
    : sort.value === "price-desc"
      ? rows.sort((a, b) => b.price - a.price)
      : rows.sort(
          (a, b) =>
            commerce.wishlist.indexOf(b.id) - commerce.wishlist.indexOf(a.id),
        );
});
// V1 overview shares the history/receipt display reference; links keep the full ID.
const orderRef = (id: string) => v2 ? id : compactOrderReference(id);
// V1 overview: the order being tracked has its own card, so the recent list skips it.
const recentOrders = computed(() => {
  const trackedId = v2 ? undefined : activeOrders.value[0]?.id;
  return [...orderState.orders]
    .filter((o) => o.id !== trackedId)
    .sort((x, y) => y.isoDate.localeCompare(x.isoDate))
    .slice(0, 3);
});
const recentAmounts = computed(() => new Map(recentOrders.value.map(order => {
  const remaining = order.statusKey === "cancelled" ? null : nonCancelledSellerTotal(order.sellerOrders);
  const label = order.statusKey === "cancelled" ? "Giá trị trước khi hủy"
    : remaining !== null ? "Tổng phần đơn không hủy"
    : order.sellerOrders?.some(part => part.status === "cancelled") ? "Tổng lúc đặt" : "";
  return [order.id, {value: remaining ?? order.total, label}];
})));
const latestDelivered = computed(
  () =>
    [...orderState.orders]
      .filter((o) => o.statusKey === "delivered" || o.statusKey === "completed")
      .sort((a, b) => b.isoDate.localeCompare(a.isoDate))[0],
);
const activeOrders = computed(() =>
  [...orderState.orders]
    .filter((o) => isActiveOrder(o.statusKey))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate)),
);
const activeOrderCount = computed(()=>serverPaged.value?(orderCounts.value.active??0):activeOrders.value.length);
const suggestions = computed(() =>
  // V3 suggestion shelves show single products; combos have their own screen.
  recommendations(__STOREFRONT_DESIGN__ === "v3" ? products.filter((p) => p.category !== "combo") : products, {
    mode: "personal",
    viewed: discovery.viewed,
    wishlist: commerce.wishlist,
    cart: commerce.cart,
    limit: 4,
  }),
);
const recentlyViewed = computed(() =>
  resolveRecent(products, discovery.viewed, "", 4),
);
const busy = ref(false),
  addressLoading = ref(false),
  addressError = ref(""),
  formError = ref(""),
  profileError = ref(""),
  profileNotice = ref("");
const profileRecovery=ref(false), addressRecovery=ref(false), addressNotice=ref('');
const profileChecking=ref(false), addressChecking=ref(false);
let reviewProfileRead:(()=>Promise<void>)|undefined, reviewAddressRead:(()=>Promise<void>)|undefined;
function clearProfileRecovery(){profileRecovery.value=false;reviewProfileRead=undefined;}
function clearAddressRecovery(){addressRecovery.value=false;reviewAddressRead=undefined;}
const profilePhase=computed(()=>profileChecking.value?'checking':busy.value?'pending':profileRecovery.value?'recovery':
  profileNotice.value==="Đã lưu thông tin cá nhân."?'success':profileError.value?'retry':'idle');
const addressPhase=computed(()=>addressChecking.value?'checking':busy.value?'pending':addressRecovery.value?'recovery':formError.value?'retry':'idle');
watch(customer.connected,()=>{clearProfileRecovery();clearAddressRecovery();addressNotice.value='';},{flush:'sync'});

const editing = ref(""),
  showAddressForm = ref(false),
  confirmDelete = ref("");
const address = reactive({ label: "", name: "", phone: "", street: "" });
let addressCreateIntent: {session:number;fields:string;key:string}|undefined;
const draft = reactive({ name: "", phone: "", email: "", dob: "" });
type ProfileFields={name:string;phone:string};
type AddressFields={recipient:string;phone:string;address:string};
let profileBaseline:ProfileFields={name:"",phone:""};
let addressBaseline:AddressFields|undefined;
let addressDeleteReview:{id:string;fields:AddressFields}|undefined;
const profileKeys=["name","phone"] as const;
const addressKeys=["recipient","phone","address"] as const;
const addressLabels={recipient:"Người nhận",phone:"Điện thoại",address:"Địa chỉ"};
const profileLabels={name:"Họ và tên",phone:"Điện thoại"};
const addressFields=(row:Address):AddressFields=>({recipient:row.recipient??row.label,phone:row.phone??"",address:row.detail});
const addressDraft=():AddressFields=>({recipient:address.name.trim(),phone:address.phone.trim(),address:address.street.trim()});
function fillAddressFields(next:AddressFields){Object.assign(address,{name:next.recipient,phone:next.phone,street:next.address});}
function reviewConflict<T extends Record<string,string>>(before:T,desired:T,latest:T,keys:readonly (keyof T)[],labels:Record<keyof T,string>) {
  const changed=keys.filter(key=>desired[key]!==before[key]&&latest[key]!==before[key]&&latest[key]!==desired[key]);
  return changed.map(key=>labels[key]+": "+(latest[key]||"chưa có")).join("; ");
}

function syncProfile() {
  Object.assign(draft, {
    name: auth.profile.name,
    phone: auth.profile.phone,
    email: auth.profile.email,
    dob: auth.profile.dob,
  });
  profileBaseline={name:auth.profile.name,phone:auth.profile.phone};
}
watch(customer.profileReady, (ready) => {
  if (ready) syncProfile();
});
if (__STOREFRONT_DESIGN__ !== 'v2') {
  watch(tab, (current) => {
    if (current === 'vouchers' && !dealsState.walletLoading) void loadSavedVouchers();
  }, { immediate: true });
}
watch(tab, () => {
  syncProfile();
  profileValidation.reset();addressValidation.reset();
  formError.value = "";
  profileError.value = "";
  profileNotice.value = "";
  addressNotice.value = "";
  showAddressForm.value = false;
  confirmDelete.value = "";
  stopSelecting();
  if (tab.value === "wishlist" || (!v2 && tab.value === "overview")) void refreshWishes();
});
type RemoteAddress = { id: string; recipient: string; phone: string; address: string };
function localAddress(a: RemoteAddress): Address {
  return { id: a.id, label: a.recipient, recipient: a.recipient, phone: a.phone, detail: a.address, isDefault: false, type: "home" };
}
function currentAddressSession(session: number) {
  return customer.connected.value && session === customer.sessionRevision();
}
async function loadAddresses(): Promise<RemoteAddress[] | null> {
  if (!customer.remote) return null;
  const session = customer.sessionRevision();
  addressLoading.value = true;
  addressError.value = "";
  try {
    const rows = await customer.request<RemoteAddress[]>("/commerce/addresses");
    if (!currentAddressSession(session)) return null;
    auth.addresses.splice(0, auth.addresses.length, ...rows.map(localAddress));
    return rows;
  } catch {
    if (currentAddressSession(session)) addressError.value = "Chưa tải được địa chỉ. Vui lòng thử lại.";
    return null;
  } finally {
    addressLoading.value = false;
  }
}
function rememberConfirmedAddress(row: RemoteAddress) {
  const index = auth.addresses.findIndex(a => a.id === row.id);
  if (index < 0) auth.addresses.push(localAddress(row));
  else auth.addresses.splice(index, 1, localAddress(row));
}
function addressContact(a: Address) {
  const name = !v2 && a.recipient === a.label ? "" : a.recipient;
  return [name, a.phone].filter(Boolean).join(" · ");
}
const addressValidation=useFieldValidation(['name','phone','street'] as const,
  field=>validateDelivery(address)[field]||'',field=>document.getElementById('account-addr-'+field));
const profileValidation=useFieldValidation(['name','phone'] as const,field=>{
  if(field==='name')return !draft.name.trim()||draft.name.trim().length>200?'Nhập họ và tên hợp lệ.':'';
  return draft.phone.trim()&&validateDelivery({name:draft.name.trim()||'Khách',phone:draft.phone,street:'Địa chỉ'}).phone?'Nhập số điện thoại hợp lệ.':'';
},field=>document.getElementById('account-prof-'+field));
const addressFieldErrors = reactive<{ name?: string; phone?: string; street?: string }>({});
const profileFieldErrors = reactive<{ name?: string; phone?: string }>({});
function clearAddressErrors() {
  addressValidation.reset();
  delete addressFieldErrors.name;
  delete addressFieldErrors.phone;
  delete addressFieldErrors.street;
}
function openAddress(a?: Address) {
  if(busy.value)return;
  clearAddressRecovery();addressNotice.value="";
  editing.value = a?.id || "";
  addressBaseline=a?addressFields(a):undefined;
  Object.assign(address, {
    label: a?.label || "",
    name: a?.recipient || auth.profile.name,
    phone: a?.phone || auth.profile.phone,
    street: a?.detail || "",
  });
  formError.value = "";
  clearAddressErrors();
  showAddressForm.value = true;
}
function closeAddress() {
  clearAddressRecovery();
  showAddressForm.value = false;
  editing.value = "";
  addressBaseline=undefined;
  formError.value = "";
  clearAddressErrors();
}
async function saveAddress() {
  if (busy.value) return;
  if(!v2&&addressRecovery.value&&reviewAddressRead){
    busy.value=true;addressChecking.value=true;
    try{await reviewAddressRead();}finally{addressChecking.value=false;busy.value=false;}
    return;
  }
  formError.value = "";
  if(!v2){if(!(await addressValidation.validateAll(['name','phone','street'])))return;if(tab.value!=='addresses'||!showAddressForm.value)return;}
  if(busy.value)return;
  if(v2){
  clearAddressErrors();
  const errors = validateDelivery(address);
  if (Object.keys(errors).length) {
    if (errors.name) addressFieldErrors.name = errors.name;
    if (errors.phone) addressFieldErrors.phone = errors.phone;
    if (errors.street) addressFieldErrors.street = errors.street;
    await nextTick();
    const firstId = errors.name ? "account-addr-name" : errors.phone ? "account-addr-phone" : "account-addr-street";
    document.getElementById(firstId)?.focus();
    return;
  }
  }
  busy.value = true;
  const fields=addressDraft();
  const id = editing.value;
  const session = customer.sessionRevision();
  const expected=!v2&&id&&addressBaseline?{...addressBaseline}:undefined;
  const touched=expected?addressKeys.filter(key=>fields[key]!==expected[key]):addressKeys;
  const matches=(row:RemoteAddress)=>touched.every(key=>row[key]===fields[key]);
  function applyConfirmed(row:RemoteAddress){
    if(!expected||!id){finish();return;}
    const current=addressDraft(),latest={recipient:row.recipient,phone:row.phone,address:row.address};
    const newer=addressKeys.some(key=>current[key]!==fields[key]);
    addressBaseline=latest;
    if(!newer){finish();return;}
    // Preserve input typed while the write/read-back was in flight.
    fillAddressFields(Object.fromEntries(addressKeys.map(key=>[key,current[key]!==fields[key]?current[key]:latest[key]])) as AddressFields);
    formError.value="Đã lưu địa chỉ trước đó. Nội dung mới chưa được lưu.";
  }
  if (!v2 && !id) {
    const fingerprint = JSON.stringify(fields);
    if (addressCreateIntent?.session !== session || addressCreateIntent.fields !== fingerprint) {
      addressCreateIntent = { session, fields: fingerprint, key: createId() };
    }
  }
  const key = !v2 && !id ? addressCreateIntent?.key : undefined;
  const finish = () => {
    if (!id) addressCreateIntent = undefined;
    closeAddress();
    if(!v2)addressNotice.value="Đã lưu địa chỉ";
    else actions.showToast("Đã lưu địa chỉ");
  };
  try {
    const result = await customer.request<RemoteAddress>(
      "/commerce/addresses" + (id ? "/" + encodeURIComponent(id) : ""),
      id ? "PATCH" : "POST", key ? { ...fields, key } : expected ? {...fields,expected} : fields,
    );
    if (!currentAddressSession(session)) return;
    const rows = await loadAddresses();
    if (!currentAddressSession(session)) return;
    // A successful write is authoritative even when the subsequent list read fails.
    const confirmed=rows?.find(row=>row.id===(id||result.id))
      ?? (typeof result?.id==="string"&&typeof result?.recipient==="string"?result:undefined)
      ?? (id?{id,...fields}:undefined);
    if(!v2&&!rows&&confirmed)rememberConfirmedAddress(confirmed);
    if(!v2&&id&&confirmed)applyConfirmed(confirmed);
    else finish();
  } catch (error) {
    if (!currentAddressSession(session)) return;
    const status = (error as { status?: number })?.status;
    if(!v2&&(error as {reason?:string})?.reason==='INVALID_DELIVERY_PHONE'){
      addressValidation.setServerError('phone','Nhập số điện thoại hợp lệ.');
      await addressValidation.focus('phone');return;
    }
    if(!v2&&id&&expected&&(status===409||status===404)){
      const rows=await loadAddresses();
      if(!currentAddressSession(session))return;
      const latest=rows?.find(row=>row.id===id);
      if(latest){
        const current=addressDraft();
        const values={recipient:latest.recipient,phone:latest.phone,address:latest.address};
        const conflicts=reviewConflict(expected,current,values,addressKeys,addressLabels);
        addressBaseline=values;
        fillAddressFields(Object.fromEntries(addressKeys.map(key=>[key,current[key]!==expected[key]?current[key]:values[key]])) as AddressFields);
        formError.value="Địa chỉ vừa thay đổi trên thiết bị khác. "+(conflicts?"Giá trị hiện tại: "+conflicts+". ":"")+"Kiểm tra rồi lưu lại.";
      }else formError.value=rows?"Địa chỉ không còn tồn tại. Đóng form và kiểm tra lại danh sách.":"Chưa tải được địa chỉ mới. Kiểm tra kết nối rồi thử lại.";
      return;
    }
    if (!v2 && (status === undefined || status >= 500)) {
      try {
        // Look up the exact creation key, never a coincidentally identical address.
        const rows = id ? await loadAddresses() : key ? await customer.request<RemoteAddress[]>("/commerce/addresses?creationKey=" + encodeURIComponent(key)) : null;
        if (!currentAddressSession(session)) return;
        const confirmed = rows?.find(row => (!id || row.id === id) && matches(row));
        if (confirmed) {
          if (!id) {
            const fresh = await loadAddresses();
            if (!currentAddressSession(session)) return;
            if (!fresh) rememberConfirmedAddress(confirmed);
          }
          if(id&&expected)applyConfirmed(confirmed);
          else finish();
          return;
        }
      } catch { /* retain draft and creation key for explicit retry */ }
      if (currentAddressSession(session)) {
        formError.value = "Chưa xác nhận được địa chỉ. Kiểm tra lại trước khi lưu.";
        addressRecovery.value=true;
        reviewAddressRead=async()=>{
          try{
            const rows=id?await loadAddresses():key?await customer.request<RemoteAddress[]>("/commerce/addresses?creationKey="+encodeURIComponent(key)):null;
            if(!currentAddressSession(session))return;
            if(!rows){formError.value="Chưa kiểm tra được địa chỉ. Thử lại khi có kết nối.";return;}
            const confirmed=rows.find(row=>(!id||row.id===id)&&matches(row));
            if(confirmed){
              if(!id){const fresh=await loadAddresses();if(!currentAddressSession(session))return;if(!fresh)rememberConfirmedAddress(confirmed);}
              clearAddressRecovery();
              if(id&&expected)applyConfirmed(confirmed);else finish();
              return;
            }
            clearAddressRecovery();
            // An unmatched read is not a successful write; preserve the exact create key and reviewed draft.
            formError.value="Chưa thấy thay đổi trong sổ địa chỉ. Kiểm tra rồi lưu lại.";
          }catch{if(currentAddressSession(session))formError.value="Chưa kiểm tra được địa chỉ. Thử lại khi có kết nối.";}
        };
      }
      return;
    }
    if (currentAddressSession(session)) formError.value = "Không thể lưu địa chỉ. Vui lòng thử lại.";
  } finally {
    busy.value = false;
  }
}
function confirmAddressRemoval(row:Address){
  if(busy.value)return;
  addressDeleteUncertain.value=false;
  confirmDelete.value=row.id;
  addressDeleteReview={id:row.id,fields:addressFields(row)};
  if (!v2) addressError.value = '';
}
function cancelAddressRemoval() {
  addressDeleteUncertain.value=false;
  confirmDelete.value = '';
  addressDeleteReview = undefined;
}
const removingAddress=ref("");
const addressDeleteUncertain=ref(false);
async function removeAddress(id: string) {
  if (busy.value) return;
  busy.value = true;
  removingAddress.value=id;
  addressError.value = "";
  const session = customer.sessionRevision();
  const finish = () => {
    confirmDelete.value = "";
    addressDeleteUncertain.value=false;
    actions.showToast("Đã xóa địa chỉ");
    void nextTick(() => {
      if (!document.activeElement || document.activeElement === document.body) {
        (document.querySelector<HTMLButtonElement>("#account-view .customer26-section-heading button, #account-view .customer26-inline-empty button")
          ?? document.getElementById("acct-addresses-heading"))?.focus();
      }
    });
  };
  try {
    if(!v2&&addressDeleteUncertain.value){
      const rows=await loadAddresses();
      if(!currentAddressSession(session))return;
      if(!rows){addressError.value="Chưa kiểm tra được việc xóa địa chỉ. Thử lại khi có kết nối.";return;}
      const latest=rows.find(row=>row.id===id);
      if(!latest){finish();return;}
      addressDeleteUncertain.value=false;
      const reviewed=addressDeleteReview?.fields;
      if(!reviewed||addressKeys.some(key=>latest[key]!==reviewed[key])){
        confirmDelete.value="";addressDeleteReview=undefined;
        addressError.value="Địa chỉ vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi xóa.";
        return;
      }
      addressError.value="Địa chỉ vẫn còn. Xác nhận nếu bạn muốn xóa.";
      return;
    }
    await customer.request("/commerce/addresses/" + encodeURIComponent(id), "DELETE",
      !v2&&addressDeleteReview?.id===id?{expected:addressDeleteReview.fields}:undefined);
    if (!currentAddressSession(session)) return;
    const rows = await loadAddresses();
    if (!currentAddressSession(session)) return;
    if (!v2 && !rows) {
      const index = auth.addresses.findIndex(a => a.id === id);
      if (index >= 0) auth.addresses.splice(index, 1);
    }
    finish();
  } catch (error) {
    if (!currentAddressSession(session)) return;
    const status = (error as { status?: number })?.status;
    if(!v2&&status===409){
      await loadAddresses();
      if(!currentAddressSession(session))return;
      confirmDelete.value="";addressDeleteReview=undefined;
      addressError.value="Địa chỉ vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi xóa.";
      return;
    }
    if (!v2 && (status === undefined || status >= 500)) {
      const rows = await loadAddresses();
      if (!currentAddressSession(session)) return;
      if (rows && !rows.some(row => row.id === id)) { finish(); return; }
      addressDeleteUncertain.value=true;
      addressError.value = "Chưa xác nhận được việc xóa địa chỉ. Kiểm tra lại trước khi xóa.";
      return;
    }
    addressError.value = "Không thể xóa địa chỉ. Vui lòng thử lại.";
  } finally {
    busy.value = false;
    removingAddress.value="";
  }
}
async function saveProfile() {
  if (busy.value || (!v2&&profilePhase.value==='success')) return;
  if(!v2&&profileRecovery.value&&reviewProfileRead){
    busy.value=true;profileChecking.value=true;
    try{await reviewProfileRead();}finally{profileChecking.value=false;busy.value=false;}
    return;
  }
  profileNotice.value = "";
  profileError.value = "";
  if(!v2){if(!(await profileValidation.validateAll(['name','phone'])))return;if(tab.value!=='profile')return;}
  if(busy.value)return;
  if(v2){
  delete profileFieldErrors.name;
  delete profileFieldErrors.phone;
  if (!draft.name.trim() || draft.name.trim().length > 200) {
    profileFieldErrors.name = "Nhập họ và tên hợp lệ.";
  }
  if (
    draft.phone.trim() &&
    validateDelivery({
      name: draft.name.trim() || "Khách",
      phone: draft.phone,
      street: "Địa chỉ",
    }).phone
  ) {
    profileFieldErrors.phone = "Nhập số điện thoại hợp lệ.";
  }
  if (profileFieldErrors.name || profileFieldErrors.phone) {
    await nextTick();
    document.getElementById(profileFieldErrors.name ? "account-prof-name" : "account-prof-phone")?.focus();
    return;
  }
  }
  busy.value = true;
  const session = customer.sessionRevision();
  const owner = customer.checkoutOwner.value;
  const update = { name: draft.name.trim(), phone: draft.phone.trim() };
  const expected={...profileBaseline};
  const touched=profileKeys.filter(key=>update[key]!==expected[key]);
  type SavedProfile={id?:string;name:string;phone:string|null;email:string};
  const readValues=(saved:SavedProfile):ProfileFields=>({name:saved.name,phone:saved.phone||""});
  const applyConfirmed=(saved:SavedProfile)=>{
    const current={name:draft.name.trim(),phone:draft.phone.trim()};
    const latest=readValues(saved);
    Object.assign(auth.profile,{...latest,email:saved.email});
    profileBaseline=latest;
    const newer=profileKeys.some(key=>current[key]!==update[key]);
    for(const key of profileKeys)if(current[key]===update[key])draft[key]=latest[key];
    draft.email=saved.email;
    profileNotice.value=newer?"Đã lưu thông tin trước đó. Nội dung mới chưa được lưu.":"Đã lưu thông tin cá nhân.";
  };
  let attempted = false;
  try {
    // The form is blank until the profile loads; saving it would erase the stored phone.
    if (customer.remote && !customer.profileReady.value) {
      profileError.value = (await customer.refreshProfile())
        ? "Đã tải lại thông tin của bạn. Kiểm tra rồi lưu lại."
        : "Chưa tải được thông tin của bạn nên chưa thể lưu. Vui lòng thử lại.";
      return;
    }
    if (customer.remote) {
      attempted = true;
      const saved = await customer.request<{
        name: string;
        email: string;
        phone: string | null;
      }>("/commerce/profile", "PATCH", {
        ...update,
        phone: update.phone || null,
        ...(!v2?{expected:{name:expected.name,phone:expected.phone||null}}:{}),
      });
      if(!v2){
        if(customer.connected.value&&session===customer.sessionRevision()&&owner===customer.checkoutOwner.value)applyConfirmed(saved);
        return;
      }
      Object.assign(auth.profile, {
        name: saved.name,
        phone: saved.phone || "",
        email: saved.email,
      });
    } else
      Object.assign(auth.profile, {
        ...update,
        email: draft.email.trim(),
        dob: draft.dob,
      });
    syncProfile();
    profileNotice.value = "Đã lưu thông tin cá nhân.";
  } catch (error) {
    const current = () => customer.connected.value && session === customer.sessionRevision() && owner === customer.checkoutOwner.value;
    const status = (error as { status?: number })?.status;
    if(!v2&&attempted&&current()&&(error as {reason?:string})?.reason==='INVALID_DELIVERY_PHONE'){
      profileValidation.setServerError('phone','Nhập số điện thoại hợp lệ.');
      await profileValidation.focus('phone');return;
    }
    if(!v2&&attempted&&owner&&current()&&status===409){
      try{
        const saved=await customer.request<SavedProfile>("/commerce/profile");
        if(!current()||saved.id!==owner)return;
        const latest=readValues(saved),draftNow={name:draft.name.trim(),phone:draft.phone.trim()};
        const conflicts=reviewConflict(expected,draftNow,latest,profileKeys,profileLabels);
        Object.assign(auth.profile,{...latest,email:saved.email});
        profileBaseline=latest;
        for(const key of profileKeys)if(draftNow[key]===expected[key])draft[key]=latest[key];
        draft.email=saved.email;
        profileError.value="Thông tin vừa thay đổi trên thiết bị khác. "+(conflicts?"Giá trị hiện tại: "+conflicts+". ":"")+"Kiểm tra rồi lưu lại.";
      }catch{if(current())profileError.value="Chưa tải được thông tin mới. Kiểm tra kết nối rồi thử lại.";}
      return;
    }
    // A lost response is not a failed save. Confirm only the reviewed changed
    // fields, not unrelated fields concurrently edited on another device.
    if (!v2 && attempted && owner && current() && (status === undefined || status >= 500)) {
      try {
        const saved = await customer.request<{ id: string; name: string; phone: string | null; email: string }>("/commerce/profile");
        if (!current()) return;
        if(saved.id===owner&&touched.every(key=>readValues(saved)[key]===update[key])){
          applyConfirmed(saved);
          return;
        }
      } catch { /* keep the draft available for an explicit retry */ }
      if (!current()) return;
      profileError.value = "Chưa xác nhận được thay đổi. Kiểm tra rồi lưu lại.";
      profileRecovery.value=true;
      reviewProfileRead=async()=>{
        try{
          const saved=await customer.request<SavedProfile>("/commerce/profile");
          if(!current()||saved.id!==owner)return;
          const latest=readValues(saved);
          clearProfileRecovery();
          if(touched.every(key=>latest[key]===update[key])){applyConfirmed(saved);profileError.value="";return;}
          const draftNow={name:draft.name.trim(),phone:draft.phone.trim()};
          const conflicts=reviewConflict(expected,draftNow,latest,profileKeys,profileLabels);
          Object.assign(auth.profile,{...latest,email:saved.email});profileBaseline=latest;
          for(const key of profileKeys)if(draftNow[key]===expected[key])draft[key]=latest[key];
          draft.email=saved.email;
          profileError.value=conflicts?"Thông tin vừa thay đổi trên thiết bị khác. Giá trị hiện tại: "+conflicts+". Kiểm tra rồi lưu lại.":"Chưa thấy thay đổi đã lưu. Kiểm tra thông tin rồi lưu lại.";
        }catch{if(current())profileError.value="Chưa kiểm tra được hồ sơ. Thử lại khi có kết nối.";}
      };
      return;
    }
    if (!v2 && customer.remote && !current()) return;
    profileError.value = "Không thể lưu thông tin. Vui lòng thử lại.";
  } finally {
    busy.value = false;
  }
}
const logoutBusy=ref(false);
async function logout() {
  if (busy.value) return;
  busy.value = true;
  logoutBusy.value=true;
  try {
    if (customer.remote) {
      try {
        await customer.logout();
      } catch {
        actions.showToast(
          "Đã thoát phiên trên thiết bị. Không xác nhận được đăng xuất máy chủ.",
        );
      }
      clearRemoteCart();
      orderState.orders.splice(0);
      auth.addresses.splice(0);
      Object.assign(auth.profile, {
        name: "",
        phone: "",
        email: "",
        dob: "",
        tier: "",
        points: 0,
      });
    }
    clearDiscovery();
    auth.signedIn = false;
    actions.switchView("login");
  } finally {
    busy.value = false;
    logoutBusy.value=false;
  }
}
let stopOrderEvents: (() => void) | undefined;
let accountOrdersTimer: ReturnType<typeof setTimeout> | undefined;
let overviewRefreshNeeded = false, overviewRefreshRunning = false, overviewDisposed = false;
function queueOverviewRefresh() {
  if (v2 || overviewDisposed) return;
  overviewRefreshNeeded = true;
  if (tab.value !== 'overview' || !customer.connected.value || overviewRefreshRunning || ordersLoading.value || accountOrdersTimer) return;
  accountOrdersTimer = setTimeout(async () => {
    accountOrdersTimer = undefined;
    if(overviewDisposed || tab.value !== 'overview' || !customer.connected.value) return;
    overviewRefreshNeeded = false; overviewRefreshRunning = true;
    try { await loadOrders(); }
    finally { overviewRefreshRunning = false; if(overviewRefreshNeeded) queueOverviewRefresh(); }
  },80);
}
watch([tab, ordersLoading], () => { if (overviewRefreshNeeded) queueOverviewRefresh(); });
function reopenVoucherWallet(){
  if(!issuerWallet)return;
  if(!router.currentRoute.value.query.partnerVoucher){walletIssuer.value='all';walletTab.value='available';}
  void loadSavedVouchers();
}
onMounted(() => {
  window.addEventListener('dop:voucher-wallet-open',reopenVoucherWallet);
  if(!v2) stopOrderEvents = customer.subscribeCustomerCommerce(kind => { if(kind === 'customer-orders'||kind === 'customer-resync') queueOverviewRefresh(); });
  syncProfile();
  void loadOrders();
  void loadAddresses();
  if (tab.value === "wishlist" || (!v2 && tab.value === "overview")) void refreshWishes();
  if (!products.length && !catalogLoading.value) void loadProducts();
});
onUnmounted(()=>{ overviewDisposed = true; stopOrderEvents?.(); clearTimeout(accountOrdersTimer); window.removeEventListener('dop:voucher-wallet-open',reopenVoucherWallet); });
const snackArtwork = contentArtwork("premium-snack-mobile.webp");
const overviewMetrics = computed(() => [
  { key:"orders", icon:Package, title:"Đơn đang xử lý", action:"Theo dõi đơn", to:{ name:"orders", query:{ status:"active" } },
    count:ordersLoading.value ? "…" : ordersError.value ? "—" : activeOrderCount.value },
  { key:"vouchers", icon:Ticket, title:"Mã đã lưu", action:"Mở kho mã", to:{ name:"account", query:{ tab:"vouchers" } },
    count:dealsState.walletLoading ? "…" : dealsState.walletError||issuerWallet&&dealsState.partnerError ? "—" : dealsState.saved.length+(issuerWallet?dealsState.partnerOffers.filter(p=>p.saved).length:0) },
  { key:"wishlist", icon:Heart, title:"Món yêu thích", action:"Xem danh sách", to:{ name:"account", query:{ tab:"wishlist" } },
    count:!v2 && wishLoading.value ? "…" : !v2 && wishError.value ? "—" : commerce.wishlist.length },
  { key:"addresses", icon:MapPin, title:"Địa chỉ đã lưu", action:"Quản lý địa chỉ", to:{ name:"account", query:{ tab:"addresses" } },
    count:addressLoading.value ? "…" : addressError.value ? "—" : auth.addresses.length },
]);
// Same four shortcuts as the sidebar, in the sidebar's order.
const glanceMetrics = computed(() =>
  ["orders", "wishlist", "vouchers", "addresses"]
    .map((key) => overviewMetrics.value.find((metric) => metric.key === key))
    .filter((metric): metric is NonNullable<typeof metric> => !!metric),
);
const repeatCards = computed(() => {
  const basket=v2?commerce.cart:basketLines.value;
  const options=v2?undefined:{strict:true,otherCart:forGroup.value?groupSnapshotLines(basketTarget.value,false):[]};
  return serverPaged.value ? accountRebuyCardsFromSummary(rebuySummary.value??[],products,basket,v2?4:2,options)
    : accountRebuyCards(orderState.orders,products,basket,v2?4:2,options);
});
const activeOrderArtwork = computed(() => {
  if (!activeOrders.value[0]) return [];
  const catalog = new Map(products.map(product => [product.id, product]));
  return activeOrders.value[0].items.flatMap(item => {
    const product = catalog.get(item.id);
    if (!product) return [];
    const unit = product.units?.find(u => u.id === item.unitId);
    return [{ key: item.id + ':' + (item.unitId ?? ''), product: !v2 ? recordedUnitArtwork(product,item) : unit
      ? { ...product, imagePath: unit.imagePath ?? product.imagePath }
      : product }];
  }).filter((item, index, rows) => rows.findIndex(row=>row.key===item.key)===index).slice(0,3);
});
</script>
<template>
  <main id="account-view" class="account-view active customer26 purchase-page"
    :class="{ 'v2-account-overview': v2 && tab === 'overview', 'v2-notifications-view': v2 && tab === 'notifications', 'v2-account-subpage': v2AccountSubpage }"
    :data-account-section="v2AccountSubpage ? tab : undefined">
    <div class="container">
      <BreadcrumbTrail :parents="tab === 'overview' ? [] : [{ label: 'Tài khoản', to: '/account' }]"
        :current="tab === 'overview' ? 'Tài khoản' : titles[tab]" />

      <div class="customer26-layout">
        <CustomerNav v-if="!v2 || tab !== 'notifications'" :current="tab" :show-notification-preferences="showNotificationPreferences">
          <template v-if="!v2 && isSignedIn" #footer>
            <button type="button" class="acct-logout" :disabled="busy" :aria-busy="logoutBusy||undefined" @click="logout">
              <LogOut :size="19" aria-hidden="true"/><span>{{ logoutBusy ? "Đang đăng xuất…" : "Đăng xuất" }}</span>
            </button>
          </template>
        </CustomerNav>
        <div class="customer26-content">
          <PurchasePageHeader
            v-if="!v2 && tab !== 'overview'"
            kicker="DOP MART · YOUR SPACE"
            :title="titles[tab]"
            description="Quản lý trải nghiệm mua sắm tại DOP Mart."
          >
            <template v-if="!isSignedIn" #action
              ><RouterLink
                class="purchase-btn purchase-btn-outline"
                to="/login"
                ><UserRound :size="17" /> Đăng nhập</RouterLink
              ></template
            >
          </PurchasePageHeader>
          <header v-if="v2AccountSubpage" class="v2-account-subpage-heading">
            <p>Góc riêng của bạn</p>
            <h1>{{ titles[tab] }}</h1>
            <p>{{ v2AccountDescriptions[tab] }}</p>
          </header>
          <template v-if="tab === 'overview'">
            <header v-if="v2" class="v2-account-greeting">
              <div>
                <p>Góc riêng của bạn</p>
                <h1>{{ isSignedIn && auth.profile.name.trim() ? `Chào ${auth.profile.name.trim()}, hôm nay ăn gì?` : "Chào mừng đến DOP Mart!" }}</h1>
              </div>
              <button v-if="isSignedIn" class="purchase-btn purchase-btn-outline" :disabled="busy" @click="logout">
                <LogOut :size="17" aria-hidden="true" /> {{ busy ? "Đang đăng xuất…" : "Đăng xuất" }}
              </button>
              <RouterLink v-else class="purchase-btn purchase-btn-outline" to="/login"><UserRound :size="17" aria-hidden="true" /> Đăng nhập</RouterLink>
            </header>
            <section v-else class="acct-greeting">
              <div class="acct-greeting-copy">
                <h1>Tài khoản của tôi</h1>
                <p>{{ isSignedIn && auth.profile.name.trim() ? "Xin chào, " + auth.profile.name + "! " : "" }}Ở nhà có vợ – Ở công ty có DOP.</p>
                <div class="acct-greeting-actions">
                  <RouterLink v-if="!isSignedIn" class="purchase-btn acct-greeting-cta" to="/products">Khám phá món ngon <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
                  <RouterLink v-if="!isSignedIn" class="purchase-btn acct-greeting-ghost" to="/login">Đăng nhập</RouterLink>
                </div>
              </div>
              <img class="acct-greeting-art" :src="snackArtwork" alt="" width="768" height="576" decoding="async" />

            </section>
            <div v-if="v2" class="v2-account-metrics" aria-label="Tổng quan tài khoản">
              <RouterLink v-for="metric in overviewMetrics" :key="metric.key" :to="metric.to" :data-metric="metric.key">
                <span class="v2-account-metric-label"><component :is="metric.icon" :size="18" aria-hidden="true" />{{ metric.title }}</span>
                <strong>{{ metric.count }}</strong>
                <span class="v2-account-metric-action">{{ metric.action }} <ArrowRight :size="14" aria-hidden="true" /></span>
              </RouterLink>
            </div>
            <nav v-else class="acct-glance" aria-label="Tổng quan tài khoản">
              <RouterLink v-for="metric in glanceMetrics" :key="metric.key" :to="metric.to" :data-metric="metric.key">
                <span class="acct-glance-icon"><component :is="metric.icon" :size="20" aria-hidden="true" /></span>
                <strong>{{ metric.count }}</strong>
                <span class="acct-glance-label">{{ metric.title }}</span>
              </RouterLink>
            </nav>
            <div v-if="v2 && isSignedIn" class="v2-account-order-board">
              <section aria-labelledby="account-active-order-title">
                <h2 id="account-active-order-title">Đơn đang xử lý</h2>
                <div class="purchase-panel v2-account-active-order">
                  <p v-if="ordersLoading" role="status">Đang tải đơn hàng…</p>
                  <div v-else-if="ordersError">
                    <p role="alert">{{ ordersError }}</p>
                    <button type="button" class="purchase-text-link" @click="loadOrders()">Thử lại</button>
                  </div>
                  <p v-else-if="!activeOrders.length">Bạn không có đơn nào đang xử lý.</p>
                  <template v-else>
                    <div class="v2-account-active-meta">
                      <div>
                        <strong>#{{ activeOrders[0].id }} · {{ activeOrders[0].items.reduce((sum, item) => sum + item.qty, 0) }} món</strong>
                        <p>{{ activeOrders[0].dateLabel }}</p>
                      </div>
                      <span class="customer26-status" :data-status="activeOrders[0].statusKey">{{ activeOrders[0].status }}</span>
                    </div>
                    <ul v-if="activeOrderArtwork.length" class="v2-account-active-art" aria-hidden="true">
                      <li v-for="item in activeOrderArtwork" :key="item.key"><CatalogProductArtwork :product="item.product" alt="" /></li>
                    </ul>
                    <OrderTracking :status="activeOrders[0].statusKey" />
                    <RouterLink :to="{ name: 'orders', query: { order: activeOrders[0].id } }" class="purchase-text-link">
                      Xem chi tiết đơn hàng <ArrowRight :size="16" aria-hidden="true" />
                    </RouterLink>
                  </template>
                </div>
              </section>
              <section aria-labelledby="account-rebuy-title">
                <h2 id="account-rebuy-title">Món quen, mua lại nhanh</h2>
                <p v-if="ordersLoading || catalogLoading" class="v2-account-rebuy-note" role="status">Đang kiểm tra món đã mua…</p>
                <div v-else-if="ordersError || catalogError || rebuySummaryError" class="v2-account-rebuy-note">
                  <p>Chưa kiểm tra được món để mua lại.</p>
                  <button v-if="catalogError" type="button" class="purchase-text-link" @click="loadProducts">Thử tải sản phẩm</button>
                  <button v-if="ordersError || rebuySummaryError" type="button" class="purchase-text-link" @click="loadOrders()">Thử lại</button>
                </div>
                <p v-else-if="!latestDelivered" class="v2-account-rebuy-note">Các món sẽ xuất hiện sau khi bạn nhận đơn hàng.</p>
                <template v-else>
                  <ul v-if="repeatCards.length" class="v2-account-repeat-art" aria-label="Món từ đơn đã nhận">
                    <li v-for="card in repeatCards" :key="card.row.key">
                      <div class="v2-account-repeat-photo">
                        <CatalogProductArtwork :product="card.artwork" alt="" />
                      </div>
                      <strong>{{ card.row.name }}</strong>
                      <small v-if="card.row.unitName">{{ card.row.unitName }}</small>
                      <RouterLink v-if="card.row.quantity > 0"
                        :to="{ name: 'orders', query: { order: card.orderId, rebuy: '1', rebuyItem: card.row.key } }"
                        class="v2-account-rebuy-action"
                        :aria-label="'Mua lại ' + card.row.name + (card.row.unitName ? ' · ' + card.row.unitName : '')">
                        <Plus :size="15" aria-hidden="true" /> Mua lại
                      </RouterLink>
                      <span v-else class="v2-account-unavailable">{{ card.row.unavailableUnit ? 'Không còn quy cách đã mua' : 'Chưa thể thêm' }}</span>
                    </li>
                  </ul>
                  <p v-else class="v2-account-rebuy-note">Chưa có món từ đơn cũ trong danh mục hiện tại.</p>
                  <RouterLink :to="{ name: 'orders', query: { order: latestDelivered.id, rebuy: '1' } }" class="purchase-text-link">
                    Xem món trong đơn gần nhất <ArrowRight :size="16" aria-hidden="true" />
                  </RouterLink>
                </template>
              </section>
            </div>
            <div
              v-if="!v2 && !ordersLoading && !ordersError && (activeOrders.length || latestDelivered)"
              class="acct-focus"
              :class="{ 'is-single': !(activeOrders.length && latestDelivered) }"
            >
              <section v-if="activeOrders.length" class="purchase-panel acct-active" aria-labelledby="acct-active-title">
                <div class="acct-active-head">
                  <div>
                    <h2 id="acct-active-title">Đơn đang xử lý</h2>
                    <p class="acct-active-meta">
                      <span class="acct-order-id" :title="activeOrders[0].id">#{{ orderRef(activeOrders[0].id) }}</span>
                      <span><time :datetime="activeOrders[0].isoDate" :title="activeOrders[0].dateLabel">{{ compactOrderDate(activeOrders[0].isoDate, activeOrders[0].dateLabel) }}</time> · {{ activeOrders[0].items.reduce((sum, item) => sum + item.qty, 0) }} món</span>
                    </p>
                  </div>
                  <span class="customer26-status" :data-status="activeOrders[0].statusKey">{{ activeOrders[0].status }}</span>
                </div>
                <OrderTracking :status="activeOrders[0].statusKey" compact />
                <div class="customer26-order-product">
                  <CatalogProductArtwork v-for="item in activeOrderArtwork" :key="item.key" :product="item.product" alt="" />
                  <div class="acct-active-amount"><small>Tổng lúc đặt</small><strong>{{ formatMoney(activeOrders[0].total) }}</strong></div>
                </div>
                <div class="acct-active-links">
                  <RouterLink :to="{ name: 'orders', query: { order: activeOrders[0].id } }" class="purchase-btn purchase-btn-primary">
                    Xem chi tiết đơn hàng <ArrowRight :size="16" aria-hidden="true" />
                  </RouterLink>
                  <RouterLink v-if="activeOrderCount > 1" :to="{ name: 'orders', query: { status: 'active' } }" class="purchase-text-link">
                    Cả {{ activeOrderCount }} đơn đang xử lý <ArrowRight :size="16" aria-hidden="true" />
                  </RouterLink>
                </div>
              </section>
              <section v-if="latestDelivered" class="purchase-panel acct-reorder" aria-labelledby="acct-reorder-title">
                <span class="acct-reorder-icon" aria-hidden="true"><ShoppingBag :size="22" /></span>
                <div class="acct-reorder-copy">
                  <h2 id="acct-reorder-title">Món quen, đặt lại nhanh</h2>
                  <p>Chọn lại món từ các đơn đã nhận, theo giá và tồn kho hiện tại.</p>
                </div>
                <p v-if="rebuySummaryError" class="customer26-error" role="status">{{ rebuySummaryError }} <button type="button" class="purchase-text-link" @click="loadOrders()">Thử lại</button></p>
                <div v-else-if="repeatCards.length" class="customer26-order-products">
                  <div
                    v-for="card in repeatCards"
                    :key="card.row.key"
                    class="customer26-order-product"
                    :data-repeat-combo="card.artwork?.category === 'combo' || card.row.key.startsWith('combo:') || undefined"
                    :data-repeat-partner="Boolean(card.artwork?.partnerStoreId || card.artwork?.partnerStore?.id) || undefined"
                  >
                    <CatalogProductArtwork :product="card.artwork" alt="" />
                    <div>
                      <strong>{{ card.row.name }}</strong>
                      <small>{{ card.row.unitName }}<template v-if="card.row.unitPrice !== null"> · {{ formatMoney(card.row.unitPrice) }}</template></small>
                      <small v-if="!card.row.quantity">Chưa thể thêm món</small>
                    </div>
                    <RouterLink v-if="card.row.quantity > 0" :to="{ name: 'orders', query: { order: card.orderId, rebuy: '1', rebuyReceived: '1', rebuyItem: card.row.key } }" class="purchase-text-link" :aria-label="'Mua lại ' + card.row.name"><Plus :size="20" aria-hidden="true" /></RouterLink>
                  </div>
                </div>
                <RouterLink
                  :to="{ name: 'orders', query: { order: latestDelivered.id, rebuy: '1', rebuyReceived: '1' } }"
                  class="purchase-btn" :class="activeOrders.length?'purchase-btn-outline':'purchase-btn-primary'"
                  >Chọn món mua lại <ArrowRight :size="16" aria-hidden="true"
                /></RouterLink>
              </section>
            </div>
            <div v-if="v2 && isSignedIn" class="v2-account-secondary">
              <section class="purchase-panel">
                <div class="v2-account-tile-heading">
                  <h2>Hồ sơ của bạn</h2>
                  <RouterLink :to="{ name: 'account', query: { tab:'profile' } }" class="purchase-text-link">Chỉnh sửa <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
                </div>
                <dl class="v2-account-profile-preview">
                  <div><dt>Họ và tên</dt><dd>{{ auth.profile.name || "Chưa cập nhật" }}</dd></div>
                  <div><dt>Số điện thoại</dt><dd>{{ auth.profile.phone || "Chưa cập nhật" }}</dd></div>
                  <div><dt>Email đăng nhập</dt><dd>{{ auth.profile.email || "Chưa cập nhật" }}</dd></div>
                </dl>
              </section>
              <section class="purchase-panel">
                <div class="v2-account-tile-heading">
                  <h2>Địa chỉ nhận hàng</h2>
                  <RouterLink :to="{ name: 'account', query: { tab:'addresses' } }" class="purchase-text-link">Quản lý <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
                </div>
                <p v-if="addressLoading" class="customer26-muted" role="status">Đang tải địa chỉ…</p>
                <p v-else-if="addressError" class="customer26-muted">{{ addressError }}</p>
                <p v-else-if="!auth.addresses.length" class="customer26-muted">Chưa có địa chỉ đã lưu.</p>
                <ul v-else class="v2-account-address-preview">
                  <li v-for="address in auth.addresses.slice(0,2)" :key="address.id">
                    <strong>{{ address.label }}</strong>
                    <span v-if="address.isDefault">Mặc định</span>
                    <p>{{ address.detail }}</p>
                  </li>
                </ul>
              </section>
            </div>
            <section v-if="v2 || ordersLoading || ordersError || recentOrders.length || !orderState.orders.length" class="purchase-panel">
              <div class="customer26-section-heading">
                <div>
                  <h2>Đơn hàng gần đây</h2>
                  <p v-if="v2">Theo dõi những đơn bạn vừa đặt.</p>
                </div>
                <RouterLink
                  v-if="recentOrders.length"
                  class="purchase-text-link"
                  to="/orders"
                  >Xem tất cả <ArrowRight :size="16"
                /></RouterLink>
              </div>
              <p v-if="ordersLoading" class="customer26-muted">
                Đang tải đơn hàng…
              </p>
              <p v-else-if="ordersError" class="customer26-error">
                {{ ordersError }}
                <button class="purchase-text-link" @click="loadOrders()">
                  Thử lại
                </button>
              </p>
              <div v-else-if="!recentOrders.length" class="customer26-inline-empty">
                <span class="customer26-inline-empty-icon" aria-hidden="true"
                  ><Package :size="22"
                /></span>
                <p>Chưa có đơn hàng nào.</p>
                <RouterLink to="/products" class="purchase-btn purchase-btn-outline"
                  >Mua sắm ngay <ArrowRight :size="15"
                /></RouterLink>
              </div>
              <RouterLink
                v-for="o in recentOrders"
                :key="o.id"
                :to="{ name: 'orders', query: { order: o.id } }"
                class="customer26-recent"
                ><span class="customer26-recent-icon"
                  ><Package :size="20"
                /></span>
                <div>
                  <strong :title="o.id">#{{ orderRef(o.id) }}</strong
                  ><small><time v-if="!v2" :datetime="o.isoDate" :title="o.dateLabel">{{ compactOrderDate(o.isoDate, o.dateLabel) }}</time><template v-else>{{ o.dateLabel }}</template><template v-if="!v2 && recentAmounts.get(o.id)?.label"> · {{ recentAmounts.get(o.id)?.label }}</template></small>
                </div>
                <span class="customer26-status" :data-status="o.statusKey">{{
                  o.status
                }}</span
                ><strong>{{ formatMoney(v2 ? o.total : recentAmounts.get(o.id)?.value ?? o.total) }}</strong></RouterLink
              >
            </section>
            <section class="purchase-panel commerce-grid-rail">
              <div class="customer26-section-heading">
                <div>
                  <h2>Món dành cho bạn</h2>
                  <p>
                    {{
                      wishes.length ||
                      discovery.viewed.length ||
                      commerce.cart.length
                        ? "Gợi ý dựa trên món bạn đã xem, yêu thích và giỏ hàng."
                        : "Khám phá các sản phẩm nổi bật tại DOP Mart."
                    }}
                  </p>
                </div>
                <RouterLink to="/products" class="purchase-text-link"
                  >Xem cửa hàng <ArrowRight :size="16"
                /></RouterLink>
              </div>
              <div
                class="product-grid customer26-grid commerce-adaptive-grid"
                :class="{ 'commerce-adaptive-grid--combo': suggestions.length && suggestions.every(item => item.category === 'combo') }"
                :aria-busy="catalogLoading"
              >
                <ProductGrid
                  :items="suggestions"
                  :loading="initialLoading"
                  :error="hasCatalogSnapshot ? null : catalogError"
                  @retry="loadProducts"
                  empty-message="Chưa có gợi ý phù hợp."
                  @wish="actions.toggleWish"
                />
              </div>
            </section>
            <DiscoveryShelf
              :items="recentlyViewed"
              title="Sản phẩm đã xem gần đây"
              description="Lịch sử xem trong phiên trình duyệt này."
              kind="recent"
              clearable
              @clear="clearViewed"
            />
          </template>
          <section v-else-if="tab === 'wishlist'" class="purchase-panel commerce-grid-rail" :class="{ 'v1-wish-listing': !v2 }">
            <div class="customer26-section-heading customer26-wishlist-heading">
              <div>
                <h2>Danh sách đã lưu</h2>
                <span v-if="!v2 && !wishLoading && !wishError" class="v1-wish-count" aria-live="polite">{{ commerce.wishlist.length }} món</span>
                <p v-if="v2 || (!wishLoading && !wishError)">
                  {{ commerce.wishlist.length }} sản phẩm yêu thích · thêm vào
                  giỏ bất cứ lúc nào.
                </p>
              </div>
              <div v-if="!v2 && wishes.length" class="v1-wish-tools" role="group" aria-label="Điều khiển danh sách yêu thích">
                <DopSelect class="v1-select-toolbar v1-mobile-toolbar-icon" label="Lọc yêu thích" :show-label="false" :model-value="wishFilter"
                  :options="wishFilters.map(([value, label]) => ({ value, label }))"
                  :active="wishFilter !== 'all'" :trigger-text="wishFilter === 'all' ? 'Bộ lọc' : undefined"
                  @change="setWishFilter">
                  <template #trigger-icon><SlidersHorizontal class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
                </DopSelect>
                <DopSelect class="v1-select-toolbar v1-mobile-toolbar-icon" label="Sắp xếp yêu thích" :show-label="false" :model-value="sort"
                  :options="wishSortOptions" :active="sort !== 'saved'" trigger-text="Sắp xếp"
                  @change="sort = String($event)">
                  <template #trigger-icon><ArrowDownUp class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
                </DopSelect>
              </div>
              <div v-if="v2" class="customer212-actions">
                <button
                  v-if="customer.remote"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="wishLoading"
                  @click="refreshWishes"
                >
                  <RefreshCw :size="16" /> Làm mới</button
                ><button
                  v-if="wishes.length"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="bulkBusy"
                  @click="selecting ? stopSelecting() : (selecting = true)"
                >
                  {{ selecting ? "Hủy chọn" : "Chọn món" }}
                </button>
              </div>
            </div>
            <p
              v-if="catalogError && hasCatalogSnapshot"
              class="commerce214-stale"
              role="status"
            >
              Chưa cập nhật được tồn kho.
              <button class="purchase-text-link" @click="loadProducts">
                Thử lại
              </button>
            </p>
            <p v-if="wishError" class="customer26-error" role="alert">
              {{ wishError }} <DopAsyncButton v-if="!v2" class="purchase-text-link" variant="ghost" icon="refresh" :phase="wishLoading?'checking':'idle'" :label="wishLoading?'Đang tải…':'Thử lại'" @click="refreshWishes"/>
            </p>
            <p v-else-if="!v2 && wishLoading && !wishes.length" role="status" class="customer26-muted">Đang tải danh sách đã lưu…</p>
            <div
              v-if="v2 && wishes.length"
              class="customer26-filters"
              aria-label="Lọc món yêu thích"
            >
              <button
                v-for="[key, label] in wishFilters"
                :key="key"
                :aria-pressed="wishFilter === key"
                @click="wishFilter = key"
              >
                {{ label }}
              </button>
            </div>
            <div v-if="commerce.wishlist.length" class="customer26-search-row" :class="{ 'v1-wish-search-actions': !v2 }">
              <DopSearchField v-if="!v2" v-model="search" class="customer26-search"
                label="Tìm sản phẩm yêu thích" placeholder="Tìm món" clear-label="Xóa từ khóa tìm món"/>
              <label v-else class="customer26-search"
                ><Search :size="18" /><input
                  v-model="search"
                  aria-label="Tìm sản phẩm yêu thích"
                  placeholder="Tìm món" /></label
              ><DopSelect v-if="v2"
                :model-value="sort"
                :options="wishSortOptions"
                label="Sắp xếp yêu thích"
                :show-label="false"
                size="lg"
                @change="sort = String($event)"
              />
              <div v-else class="customer212-actions">
                <DopAsyncButton v-if="customer.remote" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh" icon-only
                  :phase="wishLoading?'checking':'idle'" :label="wishLoading?'Đang làm mới…':'Làm mới'" title="Làm mới" @click="refreshWishes"/>
                <button v-if="wishes.length" type="button" class="purchase-btn purchase-btn-outline v1-wish-select" :disabled="bulkBusy"
                  :aria-pressed="selecting" :aria-label="selecting ? 'Hủy chọn' : 'Chọn món'" :title="selecting ? 'Hủy chọn' : 'Chọn món'"
                  @click="selecting ? stopSelecting() : (selecting = true)"><span>{{ selecting ? "Hủy chọn" : "Chọn món" }}</span><span class="v1-wish-select-compact">{{ selecting ? "Hủy" : "Chọn" }}</span></button>
              </div>
            </div>
            <div
              v-if="initialLoading"
              class="product-grid customer26-grid commerce-adaptive-grid"
              aria-busy="true"
            >
              <ProductGrid :items="[]" loading />
            </div>
            <EmptyState
              v-else-if="catalogError && !hasCatalogSnapshot"
              class="purchase-empty"
              variant="error"
              heading-level="h3"
              title="Chưa tải được sản phẩm"
              message="Kiểm tra kết nối và thử lại."
              action-label="Thử lại"
              @action="loadProducts"
            />
            <EmptyState
              v-else-if="!filteredWishes.length && (v2 || (!wishLoading && !wishError))"
              class="purchase-empty"
              icon="wishlist"
              heading-level="h3"
              :variant="wishes.length ? 'search' : 'empty'"
              :title="
                wishes.length
                  ? 'Không tìm thấy món phù hợp'
                  : 'Chưa có món yêu thích'
              "
              :message="
                wishes.length
                  ? 'Thử tìm với từ khóa khác.'
                  : 'Bấm trái tim trên sản phẩm để lưu lại cho lần sau.'
              "
            >
              <template #actions
                ><button
                  v-if="wishes.length"
                  type="button"
                  class="purchase-btn purchase-btn-outline"
                  @click="
                    search = '';
                    wishFilter = 'all';
                  "
                >
                  {{
                    wishFilter === "all" ? "Xóa từ khóa" : "Xóa bộ lọc"
                  }}</button
                ><RouterLink
                  v-else
                  to="/products"
                  class="purchase-btn purchase-btn-primary"
                  >Khám phá sản phẩm
                  <ArrowRight :size="17" aria-hidden="true" /></RouterLink
              ></template>
            </EmptyState>
            <div
              v-else-if="filteredWishes.length"
              class="product-grid customer26-grid commerce-adaptive-grid"
              :class="{ 'commerce-adaptive-grid--combo': filteredWishes.every(item => item.category === 'combo') }"
            >
              <div
                v-for="p in filteredWishes"
                :key="p.id"
                class="customer212-wish-card"
                :class="{ selected: selectedIds.includes(p.id) }"
              >
                <label v-if="selecting" class="customer212-select"
                  ><input
                    type="checkbox"
                    :aria-label="'Chọn ' + p.name"
                    :checked="selectedIds.includes(p.id)"
                    :disabled="
                      bulkBusy ||
                      (!eligible(p.id) && !selectedIds.includes(p.id))
                    "
                    @change="
                      selectWish(
                        p.id,
                        ($event.target as HTMLInputElement).checked,
                      )
                    "
                  />{{ eligible(p.id) ? "Chọn món" : "Không thể thêm" }}</label
                ><ProductCard :product="p" :detail-unit="wishlistDefaultUnit(p)" @wish="actions.toggleWish" />
              </div>
            </div>
            <div v-if="selecting" class="customer212-selection">
              <div>
                <strong>Đã chọn {{ selectedIds.length }} món</strong
                ><small
                  >{{ selectedPlan.eligible.length }} món có thể thêm ·
                  {{ formatMoney(selectedPlan.total) }}</small
                >
              </div>
              <DopAsyncButton v-if="!v2" class="purchase-btn purchase-btn-primary" :label="bulkBusy?'Đang thêm…':forGroup?'Thêm vào giỏ nhóm':'Thêm vào giỏ cá nhân'"
                :phase="bulkBusy?'pending':'idle'" :disabled="bulkBusy||customer.busy.value||groupBasketBlocked||!selectedPlan.eligible.length" @click="addSelected"/>
              <button v-else
                class="purchase-btn purchase-btn-primary"
                :disabled="
                  bulkBusy ||
                  customer.busy.value ||
                  groupBasketBlocked ||
                  !selectedPlan.eligible.length
                "
                @click="addSelected"
              >
                {{ bulkBusy ? "Đang thêm…" : forGroup ? "Thêm vào giỏ nhóm" : "Thêm vào giỏ cá nhân" }}
              </button>
            </div>
            <div v-if="bulkMessage" class="customer212-feedback" role="status">
              {{ bulkMessage }}
              <RouterLink :to="bulkBasketCode ? { name: 'group-order', params: { code: bulkBasketCode } } : '/cart'"
                class="purchase-text-link">{{ bulkBasketCode ? "Xem giỏ nhóm" : "Xem giỏ cá nhân" }} <ArrowRight :size="16"
              /></RouterLink>
            </div>
            <p
              v-if="
                !catalogLoading &&
                !catalogError &&
                commerce.wishlist.length > wishes.length
              "
              class="purchase-note"
            >
              Một số sản phẩm đã lưu không còn trong danh mục hiện tại.
            </p>
          </section>
          <section v-else-if="tab === 'vouchers'" class="purchase-panel" :class="{ 'customer26-voucher-panel': !v2 }">
            <div class="customer26-section-heading">
              <div>
                <h2>Kho mã ưu đãi</h2>
                <p>
                  {{ issuerWallet ? "Tối đa 30 mã khả dụng. Mã đã dùng hoặc hết hiệu lực vẫn có thể xem lại." : "Mã được lưu theo tài khoản. Điều kiện và hiệu lực được kiểm tra khi thanh toán." }}
                </p>
              </div>
              <RouterLink
                v-if="!v1Wallet && (dealsState.saved.length||visiblePartnerCodes.length)"
                to="/deals"
                class="purchase-text-link"
                >Khám phá ưu đãi <ArrowRight :size="16"
              /></RouterLink>
            </div>
            <nav v-if="v1Wallet" class="v1-wallet-links" aria-label="Liên kết ưu đãi">
              <RouterLink to="/deals" class="purchase-text-link">Khám phá ưu đãi <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
              <RouterLink v-if="showPrepaidCards" to="/prepaid" class="purchase-text-link">DOP Gift <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
            </nav>
            <RouterLink v-if="showPrepaidCards && !v1Wallet" to="/prepaid" class="purchase-btn purchase-btn-outline">
              Thẻ trả trước DOP Mart <ArrowRight :size="16" aria-hidden="true" />
            </RouterLink>
            <p v-if="walletSourceLoading && (!v1Wallet || !walletRows.length)" role="status">Đang tải ưu đãi đã lưu…</p>
            <EmptyState
              v-else-if="dealsState.walletError && !v1Wallet"
              variant="error"
              :message="dealsState.walletError"
              action-label="Thử lại"
              @action="loadSavedVouchers"
            />
            <template v-else>
              <p v-if="v1Wallet&&dealsState.walletError" class="purchase-note" role="status">{{dealsState.walletError}} <DopAsyncButton variant="ghost" icon="refresh" class="purchase-text-link" :phase="dealsState.walletLoading?'checking':'idle'" :disabled="!!changingWallet||!!choosingWallet||dealsState.walletBusy" :label="dealsState.walletLoading?'Đang tải…':'Thử lại'" @click="loadSavedVouchers"/></p>
              <p v-if="issuerWallet&&dealsState.partnerError" class="purchase-note" role="status">{{dealsState.partnerError}} <DopAsyncButton v-if="v1Wallet" variant="ghost" icon="refresh" class="purchase-text-link" :phase="dealsState.partnerLoading?'checking':'idle'" :disabled="!!changingWallet||!!choosingWallet||dealsState.walletBusy" :label="dealsState.partnerLoading?'Đang tải…':'Thử lại'" @click="loadPartnerVouchers(true)"/><button v-else class="purchase-text-link" type="button" @click="loadPartnerVouchers(true)">Thử lại</button></p>
              <div v-if="v1Wallet" class="v1-wallet-toolbar">
                <div class="v1-wallet-tabs" role="group" aria-label="Trạng thái voucher">
                  <button v-for="item in walletTabs" :key="item.key" type="button" class="purchase-btn"
                    :class="walletTab===item.key?'purchase-btn-primary':'purchase-btn-outline'" :aria-pressed="walletTab===item.key" @click="walletTab=item.key">
                    {{ item.label }} ({{ walletSourceUnknown ? "—" : walletCount(item.key) }})
                  </button>
                </div>
                <DopSelect class="v1-wallet-issuer" label="Bên phát hành" :show-label="false" :model-value="walletIssuer" :active="walletIssuer!=='all'"
                  :options="[{value:'all',label:'Tất cả bên phát hành'},{value:'dop',label:'DOP Mart'},{value:'partner',label:'Gian hàng liên kết'}]"
                  @change="walletIssuer=$event as 'all'|'dop'|'partner'" />
              </div>
            <EmptyState
              v-if="!walletRows.length && !walletSourceUnknown"
              class="purchase-empty"
              icon="voucher"
              heading-level="h3"
               :title="v1Wallet && walletTab !== 'available' ? 'Chưa có voucher ' + (walletTab==='used'?'đã dùng':'hết hiệu lực') : v1Wallet ? 'Chưa có mã khả dụng' : 'Chưa có mã đã lưu'"
              :message="!v1Wallet || walletTab==='available'?'Lưu mã yêu thích tại trang ưu đãi để dùng khi đặt hàng.':'Các mã tương ứng sẽ xuất hiện tại đây.'"
            >
              <template #actions
                ><RouterLink
                  to="/deals"
                  class="purchase-btn purchase-btn-primary"
                  >Xem ưu đãi</RouterLink
                ></template
              >
            </EmptyState>
            <div v-else-if="walletRows.length" class="customer212-vouchers" :aria-busy="v1Wallet&&walletSourceLoading||undefined">
              <article
                v-for="row in walletRows"
                :key="row.key" :id="row.partner ? 'partner-voucher-'+row.partner.id : undefined"
                class="customer212-voucher" :tabindex="row.partner ? -1 : undefined" :data-voucher-issuer="issuerWallet ? (row.partner ? 'partner' : 'dop') : undefined"
              >
                <Ticket v-if="!v1Wallet" :size="24" />
                <div>
                  <small v-if="v1Wallet" class="wallet-issuer-name voucher-issuer-name"><Store v-if="row.partner" :size="14" aria-hidden="true"/><Ticket v-else :size="14" aria-hidden="true"/><span>{{row.issuer}}</span></small>
                  <small v-else-if="issuerWallet">{{row.issuer}}</small>
                  <strong>{{row.code}}</strong>
                  <small class="wallet-voucher-status">{{row.issue || (row.saved?(v1Wallet?"Đã lưu":"MÃ ĐÃ LƯU"):(v1Wallet?"Đã sử dụng":"ĐÃ SỬ DỤNG"))}}</small>
                  <small v-if="v1Wallet&&walletBenefit(row)" class="wallet-benefit">{{walletBenefit(row)}}</small>
                  <small v-if="v1Wallet&&row.offer?.endsAt&&Number.isFinite(Date.parse(row.offer.endsAt))">Đến {{walletDates.format(new Date(row.offer.endsAt))}}</small>
                  <small v-if="v1Wallet&&!row.partner&&row.offer?.dailyAccountLimited">1 mã khai trương/ngày/tài khoản</small>
                  <small v-if="v1Wallet&&(row.offer?.ownUses??0)>0">Đã dùng {{row.offer?.ownUses}} lượt</small>
                  <small v-if="row.partner&&!row.partner.storeOpen&&!row.issue">Gian hàng chưa nhận đơn</small>
                </div>
                <div v-if="v1Wallet" class="customer216-voucher-actions">
                  <DopAsyncButton v-if="row.saved && !row.issue" class="purchase-btn purchase-btn-primary"
                    :aria-label="'Chọn mã ' + row.code + (row.partner?' · '+row.issuer:'')"
                    :label="choosingWallet===row.key?'Đang kiểm tra…':walletChoiceProblem(walletTarget(row))?.uncertain?'Kiểm tra lại':'Chọn mã'"
                    :phase="choosingWallet===row.key?'checking':walletChoiceProblem(walletTarget(row))?.uncertain?'recovery':'next'"
                    :disabled="walletBlocked||!!removalProblems[row.key]?.uncertain"
                    icon="none" lock-width :phase-labels="{next:'Chọn mã',checking:'Đang kiểm tra…',recovery:'Kiểm tra lại'}" @click="chooseWalletRow(row)"/>
                  <DopAsyncButton v-if="row.saved" class="purchase-text-link" variant="ghost"
                    :aria-label="'Bỏ lưu ' + row.code + (row.partner?' · '+row.issuer:'')"
                    :label="changingWallet===row.key?(checkingWalletRemoval?'Đang kiểm tra…':'Đang bỏ lưu…'):removalProblems[row.key]?.uncertain?'Kiểm tra lại':'Bỏ lưu'"
                    :phase="changingWallet===row.key?(checkingWalletRemoval?'checking':'pending'):removalProblems[row.key]?.uncertain?'recovery':removalProblems[row.key]?'retry':'idle'"
                    :disabled="walletBlocked" icon="none" lock-width :phase-labels="{idle:'Bỏ lưu',pending:'Đang bỏ lưu…',checking:'Đang kiểm tra…',recovery:'Kiểm tra lại',retry:'Bỏ lưu'}" @click="changeWalletRow(row)"/>
                  <small v-if="removalProblems[row.key] || walletChoiceProblem(walletTarget(row))" role="alert">
                    {{ removalProblems[row.key]?.message || walletChoiceProblem(walletTarget(row))?.message }}
                  </small>
                </div>
                <div v-else class="customer216-voucher-actions">
                  <button v-if="row.saved && !row.issue"
                    class="purchase-btn purchase-btn-primary"
                    type="button"
                    :aria-label="'Chọn mã ' + row.code + (row.partner?' · '+row.issuer:'')"
                    @click="row.partner?choosePartnerOffer(row.partner):chooseVoucher(row.code)"
                  >
                    Chọn mã</button
                  ><button
                    v-if="row.saved" class="purchase-text-link"
                    :aria-label="'Bỏ lưu ' + row.code + (row.partner?' · '+row.issuer:'')"
                    :disabled="dealsState.walletBusy"
                    @click="row.partner?removePartnerOffer(row.partner):removeVoucher(row.code)"
                  >
                    Bỏ lưu
                  </button>
                </div>
              </article>
            </div>
            </template>
            <p v-if="dealsState.saved.length || (issuerWallet && dealsState.partnerOffers.some(p=>p.saved))" class="purchase-note">
              {{ v1Wallet ? "Dùng mã ở bước thanh toán." : "Bạn có thể chọn các mã đã lưu tại bước thanh toán." }}
              <RouterLink to="/cart" :aria-label="v1Wallet ? 'Xem giỏ hàng' : undefined" class="purchase-text-link"
                >{{ v1Wallet ? "Giỏ hàng" : "Xem giỏ hàng" }}</RouterLink
              >
            </p>
          </section>
          <section v-else-if="tab === 'addresses'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2 id="acct-addresses-heading" tabindex="-1">Địa chỉ nhận hàng</h2>
                <p>Lưu thông tin văn phòng hoặc nơi nhận hàng thường dùng.</p>
              </div>
              <button
                v-if="!showAddressForm && auth.addresses.length"
                class="purchase-btn purchase-btn-primary"
                @click="openAddress()"
              >
                <Plus :size="16" aria-hidden="true" /> Thêm địa chỉ
              </button>
            </div>
            <p v-if="!v2&&addressNotice" role="status" class="customer26-success"><Check :size="18" aria-hidden="true" />{{ addressNotice }}</p>
            <p v-if="addressLoading">Đang tải địa chỉ…</p>
            <p v-if="addressError" class="customer26-error">
              {{ addressError }}
              <DopAsyncButton v-if="!v2&&customer.remote&&!confirmDelete" class="purchase-text-link" variant="ghost" icon="refresh"
                :phase="addressLoading?'checking':'idle'" :disabled="busy" :label="addressLoading?'Đang tải…':'Thử lại'" @click="loadAddresses"/>
              <button v-else-if="v2&&customer.remote" class="purchase-text-link" @click="loadAddresses">Thử lại</button>
            </p>
            <div
              v-for="a in auth.addresses"
              :key="a.id"
              class="customer26-address"
            >
              <MapPin :size="23" aria-hidden="true" />
              <div>
                <div class="customer26-address-title">
                  <strong>{{ a.label }}</strong>
                </div>
                <p v-if="addressContact(a)">{{ addressContact(a) }}</p>
                <p>{{ a.detail }}</p>
                <div class="customer26-address-actions">
                  <button
                    class="purchase-text-link"
                    :disabled="busy"
                    @click="openAddress(a)"
                  >
                    Chỉnh sửa</button
                  ><button
                    class="purchase-text-link"
                    :disabled="busy"
                    @click="confirmAddressRemoval(a)"
                  >
                    Xóa
                  </button>
                </div>
                <V1ConfirmationDialog v-if="!v2 && confirmDelete === a.id" title="Xóa địa chỉ này?" :message="`Địa chỉ ${a.detail} sẽ bị xóa khỏi sổ địa chỉ của bạn.`"
                   :confirm-label="addressDeleteUncertain?'Kiểm tra lại':'Xác nhận'" cancel-label="Hủy" :busy="busy" :error="addressError" @confirm="removeAddress(a.id)" @cancel="cancelAddressRemoval" />
                <div v-else-if="v2 && confirmDelete === a.id" class="customer26-confirm">
                  <span>Xóa địa chỉ này?</span
                  ><button
                    class="purchase-btn purchase-btn-danger"
                    :disabled="busy"
                    :aria-busy="!v2&&removingAddress===a.id||undefined"
                    @click="removeAddress(a.id)"
                  >
                    {{!v2&&removingAddress===a.id?'Đang xóa…':'Xác nhận'}}</button
                  ><button
                    class="purchase-btn purchase-btn-outline"
                    :disabled="!v2&&busy"
                    @click="confirmDelete = ''"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            </div>
            <div
              v-if="
                !auth.addresses.length && !addressLoading && !showAddressForm && (v2 || !addressError)
              "
              class="customer26-inline-empty"
            >
              <span class="customer26-inline-empty-icon" aria-hidden="true"
                ><MapPin :size="22"
              /></span>
              <p>Chưa lưu địa chỉ nào.</p>
              <button
                type="button"
                class="purchase-btn purchase-btn-primary"
                @click="openAddress()"
              >
                <Plus :size="16" aria-hidden="true" /> Thêm địa chỉ
              </button>
            </div>
            <form
              v-if="showAddressForm"
              class="customer26-form"
              novalidate
              @submit.prevent="saveAddress"
            >
              <h3>{{ editing ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới" }}</h3>
              <div v-if="!v2" class="customer26-fields">
                <DopFormField v-if="!customer.remote" id="account-addr-label" label="Tên địa chỉ">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="address.label" maxlength="100" placeholder="Ví dụ: Văn phòng"/></template>
                </DopFormField>
                <DopFormField id="account-addr-name" label="Người nhận" :error="addressValidation.errors.name" error-id="account-addr-name-err" :state="busy?'pending':'idle'">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="address.name" autocomplete="name" required maxlength="200" @blur="addressValidation.blur('name')" @input="nextTick(()=>addressValidation.change('name'))"/></template>
                </DopFormField>
                <DopFormField id="account-addr-phone" label="Điện thoại" :error="addressValidation.errors.phone" error-id="account-addr-phone-err" :state="busy?'pending':'idle'">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="address.phone" autocomplete="tel" type="tel" required maxlength="30" @blur="addressValidation.blur('phone')" @input="nextTick(()=>addressValidation.change('phone'))"/></template>
                </DopFormField>
                <DopFormField class="full" id="account-addr-street" label="Địa chỉ chi tiết" :error="addressValidation.errors.street" error-id="account-addr-street-err" :state="busy?'pending':'idle'">
                  <template #default="{attrs}"><textarea v-bind="attrs" class="checkout-input" v-model="address.street" autocomplete="street-address" rows="3" required maxlength="500" @blur="addressValidation.blur('street')" @input="nextTick(()=>addressValidation.change('street'))"/></template>
                </DopFormField>
              </div>
              <div v-else class="customer26-fields">
                <label v-if="!customer.remote"
                  >Tên địa chỉ<input
                    class="checkout-input"
                    v-model="address.label"
                    maxlength="100"
                    placeholder="Ví dụ: Văn phòng"
                /></label>
                <label
                  >Người nhận<input
                    id="account-addr-name"
                    class="checkout-input"
                    v-model="address.name"
                    autocomplete="name"
                    required
                    maxlength="200"
                    :aria-invalid="addressFieldErrors.name ? 'true' : undefined"
                    :aria-describedby="addressFieldErrors.name ? 'account-addr-name-err' : undefined"
                    @input="delete addressFieldErrors.name"
                  /><small v-if="addressFieldErrors.name" id="account-addr-name-err" class="customer26-error" role="alert">{{ addressFieldErrors.name }}</small></label>
                <label
                  >Điện thoại<input
                    id="account-addr-phone"
                    class="checkout-input"
                    v-model="address.phone"
                    autocomplete="tel"
                    type="tel"
                    required
                    maxlength="30"
                    :aria-invalid="addressFieldErrors.phone ? 'true' : undefined"
                    :aria-describedby="addressFieldErrors.phone ? 'account-addr-phone-err' : undefined"
                    @input="delete addressFieldErrors.phone"
                  /><small v-if="addressFieldErrors.phone" id="account-addr-phone-err" class="customer26-error" role="alert">{{ addressFieldErrors.phone }}</small></label>
                <label class="full"
                  >Địa chỉ chi tiết<textarea
                    id="account-addr-street"
                    class="checkout-input"
                    v-model="address.street"
                    autocomplete="street-address"
                    rows="3"
                    required
                    maxlength="500"
                    :aria-invalid="addressFieldErrors.street ? 'true' : undefined"
                    :aria-describedby="addressFieldErrors.street ? 'account-addr-street-err' : undefined"
                    @input="delete addressFieldErrors.street"
                  /><small v-if="addressFieldErrors.street" id="account-addr-street-err" class="customer26-error" role="alert">{{ addressFieldErrors.street }}</small>
                </label>
              </div>
              <p v-if="formError" class="customer26-error" role="alert">
                {{ formError }}
              </p>
              <div class="customer26-form-actions">
                <!-- Keep field focus until submit validation; blur can insert an error and move the button before pointer-up on mobile. -->
                <DopAsyncButton v-if="!v2" type="submit" class="purchase-btn purchase-btn-primary" @mousedown.prevent
                  :label="addressChecking?'Đang kiểm tra…':busy?'Đang lưu…':addressRecovery?'Kiểm tra lại':'Lưu địa chỉ'" :phase="addressPhase" :disabled="busy"/>
                <button v-else
                  class="purchase-btn purchase-btn-primary"
                  :disabled="busy"
                >
                  {{ busy ? "Đang lưu…" : "Lưu địa chỉ" }}</button
                ><button
                  type="button"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="busy"
                  @click="closeAddress"
                >
                  Hủy
                </button>
              </div>
            </form>
          </section>
          <section v-else-if="tab === 'profile'" class="purchase-panel customer26-profile-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Hồ sơ của bạn</h2>
                <p>Thông tin dùng để liên hệ và nhận hàng.</p>
              </div>
              <UserRound :size="25" class="customer26-accent" aria-hidden="true" />
            </div>
            <form class="customer26-form" novalidate @submit.prevent="saveProfile">
              <div v-if="!v2" class="customer26-fields">
                <DopFormField id="account-prof-name" label="Họ và tên" :error="profileValidation.errors.name" error-id="account-prof-name-err" :state="busy?'pending':'idle'">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="draft.name" autocomplete="name" required maxlength="200" @blur="profileValidation.blur('name')" @input="profileNotice='';nextTick(()=>profileValidation.change('name'))"/></template>
                </DopFormField>
                <DopFormField id="account-prof-phone" label="Điện thoại" :error="profileValidation.errors.phone" error-id="account-prof-phone-err" :state="busy?'pending':'idle'">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="draft.phone" type="tel" autocomplete="tel" maxlength="30" @blur="profileValidation.blur('phone')" @input="profileNotice='';nextTick(()=>profileValidation.change('phone'))"/></template>
                </DopFormField>
                <DopFormField id="account-prof-email" label="Email" :hint="customer.remote?'Email dùng để đăng nhập, không đổi được.':''" hint-id="v2-account-email-hint" :state="customer.remote?'readonly':'idle'">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="draft.email" type="email" autocomplete="email" :readonly="customer.remote"/></template>
                </DopFormField>
                <DopFormField v-if="!customer.remote" id="account-prof-dob" label="Ngày sinh">
                  <template #default="{attrs}"><input v-bind="attrs" class="checkout-input" v-model="draft.dob" placeholder="DD/MM/YYYY" autocomplete="bday"/></template>
                </DopFormField>
              </div>
              <div v-else class="customer26-fields">
                <label
                  >Họ và tên<input
                    id="account-prof-name"
                    class="checkout-input"
                    v-model="draft.name"
                    autocomplete="name"
                    required
                    maxlength="200"
                    :aria-invalid="profileFieldErrors.name ? 'true' : undefined"
                    :aria-describedby="profileFieldErrors.name ? 'account-prof-name-err' : undefined"
                    @input="delete profileFieldErrors.name; if(!v2)profileNotice=''"
                  /><small v-if="profileFieldErrors.name" id="account-prof-name-err" class="customer26-error" role="alert">{{ profileFieldErrors.name }}</small></label
                ><label
                  >Điện thoại<input
                    id="account-prof-phone"
                    class="checkout-input"
                    v-model="draft.phone"
                    type="tel"
                    autocomplete="tel"
                    maxlength="30"
                    :aria-invalid="profileFieldErrors.phone ? 'true' : undefined"
                    :aria-describedby="profileFieldErrors.phone ? 'account-prof-phone-err' : undefined"
                    @input="delete profileFieldErrors.phone; if(!v2)profileNotice=''"
                  /><small v-if="profileFieldErrors.phone" id="account-prof-phone-err" class="customer26-error" role="alert">{{ profileFieldErrors.phone }}</small></label
                ><label
                  >Email<input
                    class="checkout-input"
                    v-model="draft.email"
                    type="email"
                    autocomplete="email"
                    :aria-describedby="customer.remote ? 'v2-account-email-hint' : undefined"
                    :readonly="customer.remote" />
                  <small v-if="customer.remote" id="v2-account-email-hint">Email dùng để đăng nhập, không đổi được.</small>
                </label
                ><label v-if="!customer.remote"
                  >Ngày sinh<input
                    class="checkout-input"
                    v-model="draft.dob"
                    placeholder="DD/MM/YYYY"
                    autocomplete="bday"
                /></label>
              </div>
              <p v-if="profileError" class="customer26-error" role="alert">
                {{ profileError }}
              </p>
              <p v-if="profileNotice"  :class="!v2&&profilePhase!=='success'?'purchase-note':'customer26-success'" role="status">
                <Check v-if="v2||profilePhase==='success'" :size="18" aria-hidden="true" /> {{ profileNotice }}
              </p>
              <div class="customer26-form-actions">
                <!-- Keep field focus until submit validation; blur can insert an error and move the button before pointer-up on mobile. -->
                <DopAsyncButton v-if="!v2" type="submit" class="purchase-btn purchase-btn-primary" @mousedown.prevent
                  :label="profileChecking?'Đang kiểm tra…':busy?'Đang lưu…':profileRecovery?'Kiểm tra lại':profilePhase==='success'?'Đã lưu':'Lưu thay đổi'"
                  :phase="profilePhase" :disabled="busy"/>
                <button v-else
                  type="submit"
                  class="purchase-btn purchase-btn-primary"
                  :disabled="busy"
                >
                  {{ busy ? "Đang lưu…" : "Lưu thay đổi" }}
                </button>
              </div>
            </form>
            <AccountAuthMethods v-if="!v2 && isSignedIn" />
          </section>
          <template v-else-if="tab === 'notifications' && showNotificationPreferences">
            <div v-if="v2NotificationInbox" class="v2-notification-board">
              <NotificationInbox expanded-page />
              <NotificationPreferences />
            </div>
            <NotificationPreferences v-else />
          </template>
          <section v-else-if="tab === 'payments'" class="purchase-panel customer26-payment-panel">
            <div class="customer26-address">
              <Banknote :size="28" />
              <div>
                <strong>Thanh toán khi nhận hàng (COD)</strong>
                <p>Không cần lưu thông tin thẻ.</p>
              </div>
            </div>
          </section>

        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
/* V2 loads its own artboard overview styles. */
</style>
