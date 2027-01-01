<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import { Copy, Link2 } from '@lucide/vue';
import { copyText } from '../../../../clipboard-copy';

const props = defineProps<{ id: string; code: string; link: string; expiresAt?: string; busy?: boolean }>();
const clock=ref(Date.now());
let expiryTimer:ReturnType<typeof setInterval>|undefined;
watch(()=>props.expiresAt,()=>{
  clearInterval(expiryTimer);clock.value=Date.now();
  if(props.expiresAt)expiryTimer=setInterval(()=>{clock.value=Date.now();},1000);
},{immediate:true});
const expired = computed(() => Number.isFinite(Date.parse(props.expiresAt ?? '')) && Date.parse(props.expiresAt ?? '') <= clock.value);
const copying = ref(false);
const v1 = __STOREFRONT_DESIGN__ === "v1";
const copyingKind=ref<"code"|"link"|null>(null),successKind=ref<"code"|"link"|null>(null);
let resetTimer:ReturnType<typeof setTimeout>|undefined;
onBeforeUnmount(()=>{clearTimeout(resetTimer);clearInterval(expiryTimer);});
const notice = ref('');
const codeField = ref<HTMLInputElement>();
const linkField = ref<HTMLInputElement>();
watch(() => [props.code, props.link], () => { notice.value = ''; successKind.value=null;clearTimeout(resetTimer); });

async function copy(kind: 'code' | 'link', event: MouseEvent) {
  if (copying.value || props.busy) return;
  if (Number.isFinite(Date.parse(props.expiresAt ?? '')) && Date.parse(props.expiresAt ?? '') <= Date.now()) { notice.value = 'Mã nhận quà đã hết hạn. Chọn Đổi liên kết để cấp mã mới.'; return; }
  const value = kind === 'code' ? props.code : props.link;
  copying.value = true;copyingKind.value=kind;
  const label = kind === 'code' ? 'mã nhận quà' : 'liên kết nhận quà';
  const succeeded = await copyText(value, event.currentTarget as HTMLElement);
  copying.value = false;copyingKind.value=null;
  // Do not report success for a credential rotated while copying.
  if (value !== (kind === 'code' ? props.code : props.link)) return;
  if (succeeded) {
    notice.value = 'Đã sao chép ' + label + '.';
    if(v1){successKind.value=kind;clearTimeout(resetTimer);resetTimer=setTimeout(()=>{successKind.value=null;},1800);}
    return;
  }
  const field = kind === 'code' ? codeField.value : linkField.value;
  field?.focus();
  field?.select();
  notice.value = 'Đã chọn ' + label + '. Nhấn giữ hoặc Ctrl+C để sao chép.';
}
const reserveCopyCodeLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép mã nhận'];
const reserveCopyLinkLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép liên kết'];
</script>

<template>
  <section :id="id" class="prepaid-share" aria-label="Gửi quà">
    <header class="prepaid-share-heading">
      <strong>Gửi thẻ cho đồng nghiệp</strong>
      <p>Chọn một trong hai cách. Chỉ gửi cho người nhận; đây không phải mã đối soát tại quầy.</p>
    </header>
    <p v-if="expired">Mã và liên kết đã hết hạn. Chọn Đổi liên kết để cấp mã mới.</p>
    <template v-else>
    <div class="prepaid-share-method">
      <label :for="id + '-code'">Mã nhận quà</label>
      <div class="prepaid-share-field">
        <input :id="id + '-code'" ref="codeField" class="checkout-input" readonly :value="code" autocomplete="off" autocapitalize="off" spellcheck="false" @focus="($event.target as HTMLInputElement).select()" />
        <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="copy" aria-label="Sao chép mã nhận"
          :label="copyingKind==='code'?'Đang sao chép…':successKind==='code'?'Đã sao chép':'Sao chép mã nhận'"
          :reserve-labels="reserveCopyCodeLabels" :phase="copyingKind==='code'?'pending':successKind==='code'?'success':'idle'" :disabled="busy||copying" @click="copy('code',$event)"/>
        <button v-else type="button" class="purchase-btn purchase-btn-outline" :disabled="busy || copying" @click="copy('code', $event)"><Copy :size="16" aria-hidden="true" /> Sao chép mã nhận</button>
      </div>
      <small>Dán vào ô Nhận thẻ.</small>
    </div>
    <div class="prepaid-share-method">
      <label :for="id + '-link'">Liên kết nhận quà</label>
      <div class="prepaid-share-field">
        <input :id="id + '-link'" ref="linkField" class="checkout-input" readonly :value="link" autocomplete="off" autocapitalize="off" spellcheck="false" @focus="($event.target as HTMLInputElement).select()" />
        <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="copy" aria-label="Sao chép liên kết"
          :label="copyingKind==='link'?'Đang sao chép…':successKind==='link'?'Đã sao chép':'Sao chép liên kết'"
          :reserve-labels="reserveCopyLinkLabels" :phase="copyingKind==='link'?'pending':successKind==='link'?'success':'idle'" :disabled="busy||copying" @click="copy('link',$event)"/>
        <button v-else type="button" class="purchase-btn purchase-btn-outline" :disabled="busy || copying" @click="copy('link', $event)"><Link2 :size="16" aria-hidden="true" /> Sao chép liên kết</button>
      </div>
      <small>Mở trực tiếp để nhận thẻ.</small>
    </div>
    </template>
    <p v-if="notice" class="prepaid-share-notice" role="status">{{ notice }}</p>
  </section>
</template>
