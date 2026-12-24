<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Copy, Link2 } from '@lucide/vue';
import { copyText } from '../../../../clipboard-copy';

const props = defineProps<{ id: string; code: string; link: string; expiresAt?: string; busy?: boolean }>();
const expired = computed(() => Number.isFinite(Date.parse(props.expiresAt ?? '')) && Date.parse(props.expiresAt ?? '') <= Date.now());
const copying = ref(false);
const notice = ref('');
const codeField = ref<HTMLInputElement>();
const linkField = ref<HTMLInputElement>();
watch(() => [props.code, props.link], () => { notice.value = ''; });

async function copy(kind: 'code' | 'link', event: MouseEvent) {
  if (copying.value || props.busy) return;
  if (Number.isFinite(Date.parse(props.expiresAt ?? '')) && Date.parse(props.expiresAt ?? '') <= Date.now()) { notice.value = 'Mã nhận quà đã hết hạn. Chọn Đổi liên kết để cấp mã mới.'; return; }
  const value = kind === 'code' ? props.code : props.link;
  copying.value = true;
  const label = kind === 'code' ? 'mã nhận quà' : 'liên kết nhận quà';
  const succeeded = await copyText(value, event.currentTarget as HTMLElement);
  copying.value = false;
  // Do not report success for a credential rotated while copying.
  if (value !== (kind === 'code' ? props.code : props.link)) return;
  if (succeeded) {
    notice.value = 'Đã sao chép ' + label + '.';
    return;
  }
  const field = kind === 'code' ? codeField.value : linkField.value;
  field?.focus();
  field?.select();
  notice.value = 'Đã chọn ' + label + '. Nhấn giữ hoặc Ctrl+C để sao chép.';
}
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
        <button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy || copying" @click="copy('code', $event)"><Copy :size="16" aria-hidden="true" /> Sao chép mã nhận</button>
      </div>
      <small>Dán vào ô Nhận thẻ.</small>
    </div>
    <div class="prepaid-share-method">
      <label :for="id + '-link'">Liên kết nhận quà</label>
      <div class="prepaid-share-field">
        <input :id="id + '-link'" ref="linkField" class="checkout-input" readonly :value="link" autocomplete="off" autocapitalize="off" spellcheck="false" @focus="($event.target as HTMLInputElement).select()" />
        <button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy || copying" @click="copy('link', $event)"><Link2 :size="16" aria-hidden="true" /> Sao chép liên kết</button>
      </div>
      <small>Mở trực tiếp để nhận thẻ.</small>
    </div>
    </template>
    <p v-if="notice" class="prepaid-share-notice" role="status">{{ notice }}</p>
  </section>
</template>
