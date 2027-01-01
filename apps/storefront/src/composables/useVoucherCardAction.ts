import { reactive, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import * as customer from '../services/customer';
import { dealsState, dealsOffline, loadSavedVouchers, loadPartnerVouchers, saveVoucher, savePartnerVoucher, voucherIssue, partnerVoucherIssue } from '../stores/deals';
import { chooseCheckoutVoucher, chooseCheckoutPartnerVoucher } from '../stores/checkoutDraft';
import { shoppingForGroup, shoppingGroupCode } from '../stores/groupShopping';
import { useCartTotals } from './useCartTotals';
import { isDopVoucherEligible } from '../utils/voucherProgress';

type Target = { code: string; id?: string };
export function useVoucherCardAction(guard?: {blocked:()=>boolean;epoch:()=>number|undefined}) {
  const route = useRoute(), router = useRouter();
  const active = ref(''), checking = ref('');
  const totals=useCartTotals();
  const problems = reactive<Record<string,{ message:string; uncertain:boolean }>>({});
  const key = (v:Target)=>v.id ? 'partner:'+v.id : 'dop:'+v.code;
  const offer = (v:Target)=>v.id ? dealsState.partnerOffers.find(p=>p.id===v.id) : dealsState.offers.get(v.code);
  const saved = (v:Target)=>v.id ? !!dealsState.partnerOffers.find(p=>p.id===v.id)?.saved : dealsState.saved.includes(v.code);
  const issue=(v:Target)=>v.id ? (dealsState.partnerOffers.find(p=>p.id===v.id) ? partnerVoucherIssue(dealsState.partnerOffers.find(p=>p.id===v.id)!) : 'Không còn khả dụng') : voucherIssue(v.code);
  const problem=(v:Target)=>problems[key(v)];
  const blocked=()=>guard?.blocked()||!!active.value||!!checking.value||dealsState.walletBusy||(__STOREFRONT_DESIGN__==='v1'&&route.name==='deals'&&dealsOffline.value);
  watch(customer.connected,()=>{for(const k of Object.keys(problems))delete problems[k];active.value='';checking.value='';},{flush:'sync'});
  async function save(v:Target) {
    if (blocked() || saved(v) || issue(v) || problem(v)?.uncertain) return;
    if (!customer.connected.value) { await router.push({name:'login',query:{redirect:route.fullPath}}); return; }
    const k=key(v), revision=customer.sessionRevision();
    active.value=k;delete problems[k];
    try {
      if (!(v.id?await savePartnerVoucher(v.id):await saveVoucher(v.code)) && revision===customer.sessionRevision()) {
        problems[k]={message:dealsState.mutationError||'Chưa xác nhận được mã đã lưu. Kiểm tra lại.',uncertain:dealsState.mutationUncertain};
      }
    } finally { if(revision===customer.sessionRevision()&&active.value===k)active.value=''; }
  }
  async function check(v:Target) {
    if(blocked()||!customer.connected.value)return;
    const k=key(v), revision=customer.sessionRevision(), epoch=guard?.epoch();checking.value=k;
    try{
      const ok=v.id?await loadPartnerVouchers(true):await loadSavedVouchers();
      if(revision!==customer.sessionRevision()||guard?.blocked()||guard?.epoch()!==epoch)return;
      if(!ok){problems[k]={message:'Chưa kiểm tra được kho mã. Thử lại khi có kết nối.',uncertain:true};return;}
      delete problems[k];
    }finally{ if(revision===customer.sessionRevision()&&checking.value===k)checking.value=''; }
  }
  async function use(v:Target) {
    if(blocked()||!customer.connected.value||!saved(v)||problem(v)?.uncertain)return;
    // A read here is intentional: a stale saved state cannot select an expired or revoked offer.
    const k=key(v), revision=customer.sessionRevision(), sourcePath=route.fullPath, epoch=guard?.epoch();
    const groupCode=shoppingForGroup.value?shoppingGroupCode.value:'';
    checking.value=k;
    try{
      if(!(v.id?await loadPartnerVouchers(true):await loadSavedVouchers())||revision!==customer.sessionRevision()){
        if(revision===customer.sessionRevision())problems[k]={message:'Chưa kiểm tra được hiệu lực mã. Kiểm tra lại.',uncertain:true};
        return;
      }
      if(guard?.blocked() || guard?.epoch()!==epoch || !saved(v)||issue(v))return;
      delete problems[k];
      // The user may navigate or switch baskets while the issuer read is pending.
      // A late response must not select in a different basket or force navigation.
      if(route.fullPath!==sourcePath||(shoppingForGroup.value?shoppingGroupCode.value:'')!==groupCode)return;
      if(groupCode){
        // Group checkout has its own reviewed quote and leader permissions. Never touch the personal draft.
        await router.push({name:'group-order',params:{code:groupCode}});
        return;
      }
      const p=v.id?dealsState.partnerOffers.find(row=>row.id===v.id):undefined;
      const row=offer(v);
      if(v.id&&!p)return;
      const eligible=totals.value.selectedItems.filter(line=>{
        const product=line.product;
        if(!product||product.category==='combo'||product.id.startsWith('combo:'))return false;
        if(p) {
          if((product.partnerStoreId||product.partnerStore?.id)!==p.partnerStoreId)return false;
          const unit=product.units?.find(u=>u.id===line.unitId);
          if(line.unitId&&product.units?.length&&!unit)return false;
          const old=unit?unit.oldPrice:product.oldPrice;
          return !(old!=null&&old>(line.unitPrice??product.price));
        }
        return isDopVoucherEligible(product,line.unitId,line.unitPrice??product.price);
      });
      const total=eligible.reduce((sum,line)=>sum+line.lineTotal,0);
      // Keep the existing manual preference, but never call this an applied discount before API quote.
      if(p)chooseCheckoutPartnerVoucher(p.partnerStoreId,p.code);else chooseCheckoutVoucher(v.code);
      if(eligible.length&&total>=(row?.minimum??0)){await router.push('/cart');return;}
      if(p)await router.push({name:'partner-market',query:{shop:p.partnerStoreId}});
      else await router.push({name:'catalog'});
    }finally{if(revision===customer.sessionRevision()&&checking.value===k)checking.value='';}
  }
  return { active, checking, problem, key, save, check, use };
}
